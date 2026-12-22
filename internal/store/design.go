package store

import (
	"context"
	"database/sql"
	"errors"
)

// A design is an optional attachment. The redirect reader never joins this table.
// Previous binaries ignore it and still remove it on cascading deletes.
const designSchema = `CREATE TABLE IF NOT EXISTS qr_designs (
 qr_id TEXT PRIMARY KEY NOT NULL REFERENCES qr_codes(id) ON DELETE CASCADE,
 style TEXT NOT NULL CHECK(length(style) <= 196608)
) WITHOUT ROWID`

func (s *Store) attachDesigns() error {
	if _, err := s.db.Exec(designSchema); err != nil {
		return err
	}
	_, err := s.db.Exec("SELECT qr_id, style FROM qr_designs LIMIT 0")
	return err
}

type Design struct {
	QR    QR
	Style string
}

func ownedDesign(ctx context.Context, tx *sql.Tx, id, uid string) (Design, error) {
	q, err := qrDelDueno(ctx, tx, id, uid)
	if err != nil {
		return Design{}, err
	}
	d := Design{QR: *q}
	err = tx.QueryRowContext(ctx, "SELECT style FROM qr_designs WHERE qr_id=?", id).Scan(&d.Style)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return d, err
}

func (s *Store) ReadDesign(ctx context.Context, id, uid string) (Design, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Design{}, err
	}
	defer tx.Rollback()
	return ownedDesign(ctx, tx, id, uid)
}

// Check ownership, content and previous style within the write transaction.
func (s *Store) SaveDesign(ctx context.Context, id, uid, style string, accept func(Design) bool) (Design, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Design{}, err
	}
	defer tx.Rollback()
	d, err := ownedDesign(ctx, tx, id, uid)
	if err != nil {
		return Design{}, err
	}
	if accept == nil || !accept(d) {
		return Design{}, ErrModificado
	}
	if style == "" {
		_, err = tx.ExecContext(ctx, "DELETE FROM qr_designs WHERE qr_id=?", id)
	} else {
		_, err = tx.ExecContext(ctx, "INSERT INTO qr_designs(qr_id,style) VALUES(?,?) ON CONFLICT(qr_id) DO UPDATE SET style=excluded.style", id, style)
	}
	if err != nil {
		return Design{}, err
	}
	if err = touchLibrary(ctx, tx, id); err != nil {
		return Design{}, err
	}
	d.Style = style
	return d, tx.Commit()
}
