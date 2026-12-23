package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// Each request key is a fresh, opaque static ID, never a campaign name, a
// CSV value or an existing redirect. No receipts or extra copies of private
// content are required. An identical replay is a read, even at full quota.
type ImportItem struct {
	ID, Title, Kind, Payload string
}

type ImportResult struct {
	ID       string `json:"id"`
	Result   string `json:"result"`
	Revision string `json:"revision,omitempty"`
}

func aliasKey(title string) string {
	return strings.ToLower(norm.NFKC.String(strings.TrimSpace(title)))
}

func titles(ctx context.Context, tx *sql.Tx, uid string) (map[string]bool, int, error) {
	rows, err := tx.QueryContext(ctx, "SELECT title FROM qr_codes WHERE user_id=?", uid)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	used := make(map[string]bool)
	var n int
	for rows.Next() {
		var title string
		if err := rows.Scan(&title); err != nil {
			return nil, 0, err
		}
		used[aliasKey(title)] = true
		n++
	}
	return used, n, rows.Err()
}

// ImportStatic serializes duplicate detection, quota, insert and revision for
// a bounded chunk. Invalid rows arrive with an empty Kind and take no capacity.
// allow only consults the in-memory limiter. Never do I/O in this callback.
func (s *Store) ImportStatic(ctx context.Context, uid, campaign string, items []ImportItem, max int, allow func() bool) ([]ImportResult, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	used, count, err := titles(ctx, tx, uid)
	if err != nil {
		return nil, err
	}
	now := segundos(s.now())
	results := make([]ImportResult, len(items))
	for i, item := range items {
		out := &results[i]
		out.ID = item.ID
		if item.Kind == "" {
			out.Result = "invalid"
			continue
		}
		key := aliasKey(item.Title)
		q, err := qrDelDueno(ctx, tx, item.ID, uid)
		switch {
		case errors.Is(err, ErrNoEncontrado):
			switch {
			case used[key]:
				out.Result = "exists"
				continue
			case count >= max:
				out.Result = "quota"
				continue
			case !allow():
				out.Result = "rate"
				continue
			}
			_, err = tx.ExecContext(ctx, `INSERT INTO qr_codes
				(id, user_id, type, static_payload, static_kind, title, campaign, is_active, created_at, updated_at)
				VALUES (?, ?, 'static', ?, ?, ?, NULLIF(?, ''), 1, ?, ?)`,
				item.ID, uid, item.Payload, item.Kind, item.Title, campaign, now, now)
			if esColision(err) {
				out.Result = "conflict"
				continue
			}
			if err != nil {
				return nil, err
			}
			if err = saveOrganization(ctx, tx, item.ID, Organization{}); err != nil {
				return nil, err
			}
			used[key] = true
			count++
			q, err = qrDelDueno(ctx, tx, item.ID, uid)
			if err != nil {
				return nil, err
			}
		case err != nil:
			return nil, err
		default:
			group := ""
			if q.Campaign != nil {
				group = *q.Campaign
			}
			if q.Type != "static" || q.StaticKind == nil || *q.StaticKind != item.Kind ||
				q.StaticPayload == nil || *q.StaticPayload != item.Payload || q.Title != item.Title || group != campaign {
				out.Result = "conflict"
				continue
			}
		}
		o, err := currentOrganization(ctx, tx, *q)
		if err != nil {
			return nil, err
		}
		out.Result, out.Revision = "saved", o.Revision
	}
	return results, tx.Commit()
}
