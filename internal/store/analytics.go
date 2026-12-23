package store

import (
	"context"
	"database/sql"
	"time"
)

// Distribution contains counts, never scan identifiers. Empty keys mean that
// a visit did not supply that dimension. Every axis adds up to the same total.
type Distribution struct {
	Countries map[string]int `json:"countries"`
	Devices   map[string]int `json:"devices"`
	Browsers  map[string]int `json:"browsers"`
}

func (d *Distribution) add(country, device, browser string) {
	if d.Countries == nil {
		d.Countries = make(map[string]int)
		d.Devices = make(map[string]int)
		d.Browsers = make(map[string]int)
	}
	d.Countries[country]++
	d.Devices[device]++
	d.Browsers[browser]++
}

// ScanSeries is deliberately separate from QR. In particular the destination,
// payload, description and per-visit metadata cannot be marshalled by mistake.
type ScanSeries struct {
	ID       string        `json:"id"`
	Title    string        `json:"title"`
	Campaign string        `json:"campaign"`
	Type     string        `json:"type"`
	Created  int64         `json:"createdDay"`
	Days     map[int64]int `json:"daily,omitempty"`
	Current  Distribution  `json:"current"`
	Previous Distribution  `json:"previous"`
}

type ScanWindow struct {
	Since, From, Until time.Time // two adjacent half-open windows, clipped to retention and now
}

// ScanReport returns the current campaign and both periods in one read snapshot.
// The third connection is serialized. Late clients cancel via their own context.
// classify only returns coarse allowlisted labels, including for legacy agents.
func (s *Store) ScanReport(ctx context.Context, userID string, window ScanWindow, classify func(string) (string, string)) ([]ScanSeries, error) {
	tx, err := s.informes.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	codes, err := tx.QueryContext(ctx, `SELECT id,title,COALESCE(campaign,''),type,created_at
		FROM qr_codes WHERE user_id=? ORDER BY created_at DESC,id`, userID)
	if err != nil {
		return nil, err
	}
	out := make([]ScanSeries, 0)
	index := make(map[string]int)
	for codes.Next() {
		var q ScanSeries
		var created int64
		if err := codes.Scan(&q.ID, &q.Title, &q.Campaign, &q.Type, &created); err != nil {
			codes.Close()
			return nil, err
		}
		q.Created = created / 86400
		if q.Type == "dynamic" {
			index[q.ID] = len(out)
		}
		out = append(out, q)
	}
	codes.Close()
	if err := codes.Err(); err != nil {
		return nil, err
	}
	if len(index) == 0 || !window.Since.Before(window.Until) {
		return out, nil
	}

	// The time index covers the visit ids. Let SQLite fetch the selected
	// integer primary keys in storage order, even when visits were imported
	// out of order. The temporary set holds only ids for a single code.
	// Raw agent strings never enter a large GROUP BY or a shared cache.
	rows, err := tx.QueryContext(ctx, `SELECT q.id,v.scanned_at,
			CASE WHEN length(CAST(v.country AS BLOB))=2 AND v.country GLOB '[A-Z][A-Z]'
				AND v.country<>'XX' THEN v.country ELSE '' END,
			coalesce(substr(v.user_agent,1,1024),'')
		FROM qr_codes q CROSS JOIN qr_scans v ON v.id IN (
			SELECT id FROM qr_scans WHERE qr_id=q.id AND scanned_at>=? AND scanned_at<?
		)
		WHERE q.user_id=? AND q.type='dynamic'`,
		window.Since.Unix(), window.Until.Unix(), userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cut := window.From.Unix()
	// A per-request, bounded cache for the common short pre-classified labels.
	type labels struct{ device, browser string }
	cache := make(map[string]labels)
	// Reuse the Scan destinations within this request. Allocating them in the
	// loop makes four values escape to the heap for every single visit.
	var id, country, agent string
	var at int64
	for rows.Next() {
		if err := rows.Scan(&id, &at, &country, &agent); err != nil {
			return nil, err
		}
		i, ok := index[id]
		if !ok {
			return nil, ErrNoEncontrado
		}
		q := &out[i]
		if q.Days == nil {
			q.Days = make(map[int64]int)
		}
		q.Days[at/86400]++
		d := &q.Current
		if at < cut {
			d = &q.Previous
		}
		c, ok := cache[agent]
		if !ok {
			c.device, c.browser = classify(agent)
			if len(agent) <= 40 && len(cache) < 128 {
				cache[agent] = c
			}
		}
		d.add(country, c.device, c.browser)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
