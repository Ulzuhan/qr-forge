package store

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

// The original tables, slugs, indexes and scan reader are left intact. Older
// binaries can continue to use the database and delete a QR with its attachments.
const librarySchema = `
CREATE TABLE IF NOT EXISTS qr_folders (
 id TEXT PRIMARY KEY NOT NULL,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 label TEXT NOT NULL,
 name_key TEXT NOT NULL,
 color TEXT NOT NULL,
 revision TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))),
 UNIQUE(user_id,name_key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS qr_library (
 qr_id TEXT PRIMARY KEY NOT NULL REFERENCES qr_codes(id) ON DELETE CASCADE,
 folder_id TEXT REFERENCES qr_folders(id) ON DELETE SET NULL,
 favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0,1)),
 tags TEXT NOT NULL DEFAULT '[]',
 stamp TEXT NOT NULL DEFAULT (lower(hex(randomblob(16))))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS qr_library_folder_idx ON qr_library(folder_id);
`

func (s *Store) attachLibrary() error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(librarySchema); err != nil {
		return err
	}
	for _, query := range []string{
		"SELECT id,user_id,label,name_key,color,revision FROM qr_folders LIMIT 0",
		"SELECT qr_id,folder_id,favorite,tags,stamp FROM qr_library LIMIT 0",
	} {
		if _, err = tx.Exec(query); err != nil {
			return err
		}
	}
	return tx.Commit()
}

var (
	ErrFolderExists  = errors.New("folder already exists")
	ErrFolderLimit   = errors.New("folder limit reached")
	ErrFolderMissing = errors.New("folder not available")
	ErrLibraryValue  = errors.New("invalid library input")
)

type Folder struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	Color    string `json:"color"`
	Revision string `json:"revision"`
}
type Organization struct {
	FolderID string   `json:"folderId"`
	Favorite bool     `json:"favorite"`
	Tags     []string `json:"tags"`
	Revision string   `json:"revision"`
}

type Reference struct {
	ID       string `json:"id"`
	Revision string `json:"revision"`
}
type Library struct {
	Folders []Folder
	Codes   []QRConCuenta
	Entries map[string]Organization
}

func (s *Store) SaveFolder(ctx context.Context, user string, f Folder, remove bool) (Folder, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Folder{}, err
	}
	defer tx.Rollback()
	insert := f.ID == ""
	if insert {
		if remove || f.Revision != "" {
			return Folder{}, ErrLibraryValue
		}
		var n int
		if err = tx.QueryRowContext(ctx, "SELECT count(*) FROM qr_folders WHERE user_id=?", user).Scan(&n); err != nil {
			return Folder{}, err
		}
		if n >= 250 {
			return Folder{}, ErrFolderLimit
		}
		if f.ID, err = SlugAleatorio(18); err != nil {
			return Folder{}, err
		}
	} else {
		var version string
		err = tx.QueryRowContext(ctx, "SELECT revision FROM qr_folders WHERE user_id=? AND id=?", user, f.ID).Scan(&version)
		if errors.Is(err, sql.ErrNoRows) {
			return Folder{}, ErrNoEncontrado
		}
		if err != nil {
			return Folder{}, err
		}
		if f.Revision != version {
			return Folder{}, ErrModificado
		}
	}
	switch {
	case remove:
		_, err = tx.ExecContext(ctx, "DELETE FROM qr_folders WHERE user_id=? AND id=?", user, f.ID)
	case insert:
		err = tx.QueryRowContext(ctx, "INSERT INTO qr_folders (id,user_id,label,name_key,color) VALUES(?,?,?,?,?) RETURNING revision", f.ID, user, f.Label, strings.ToLower(f.Label), f.Color).Scan(&f.Revision)
	default:
		err = tx.QueryRowContext(ctx, "UPDATE qr_folders SET label=?,name_key=?,color=?,revision=lower(hex(randomblob(16))) WHERE user_id=? AND id=? RETURNING revision", f.Label, strings.ToLower(f.Label), f.Color, user, f.ID).Scan(&f.Revision)
	}
	if esColision(err) {
		return Folder{}, ErrFolderExists
	}
	if err != nil {
		return Folder{}, err
	}
	return f, tx.Commit()
}

func checkFolder(ctx context.Context, tx *sql.Tx, user, id string) error {
	if id == "" {
		return nil
	}
	var found bool
	err := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM qr_folders WHERE user_id=? AND id=?)", user, id).Scan(&found)
	if err == nil && !found {
		return ErrFolderMissing
	}
	return err
}

// A separate token binds selection to the original account, immutable slug,
// editable content, design and organization. A visit never invalidates a selection.
func libraryVersion(q QR, o Organization, stamp string) string {
	o.Revision = ""
	data, _ := json.Marshal(struct {
		QR           QR
		Organization Organization
		Stamp        string
	}{q, o, stamp})
	h := sha256.Sum256(data)
	return hex.EncodeToString(h[:])
}
func touchLibrary(ctx context.Context, tx *sql.Tx, id string) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO qr_library(qr_id) VALUES(?) ON CONFLICT(qr_id) DO UPDATE SET stamp=lower(hex(randomblob(16)))`, id)
	return err
}
func saveOrganization(ctx context.Context, tx *sql.Tx, id string, o Organization) error {
	if o.Tags == nil {
		o.Tags = []string{}
	}
	tags, err := json.Marshal(o.Tags)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO qr_library(qr_id,folder_id,favorite,tags) VALUES(?,NULLIF(?,''),?,?)
 ON CONFLICT(qr_id) DO UPDATE SET folder_id=excluded.folder_id,favorite=excluded.favorite,tags=excluded.tags,stamp=lower(hex(randomblob(16)))`,
		id, o.FolderID, boolAEntero(o.Favorite), string(tags))
	return err
}

func organization(q QR, folderID string, favorite bool, encoded, stamp string) (Organization, error) {
	o := Organization{FolderID: folderID, Favorite: favorite, Tags: []string{}}
	if err := json.Unmarshal([]byte(encoded), &o.Tags); err != nil {
		return Organization{}, err
	}
	o.Revision = libraryVersion(q, o, stamp)
	return o, nil
}

func currentOrganization(ctx context.Context, tx *sql.Tx, q QR) (Organization, error) {
	var id, tags, stamp string
	var star bool
	err := tx.QueryRowContext(ctx, `SELECT coalesce(folder_id,''), favorite, tags, stamp FROM qr_library WHERE qr_id=?`, q.ID).Scan(&id, &star, &tags, &stamp)
	if errors.Is(err, sql.ErrNoRows) {
		return organization(q, "", false, "[]", "")
	}
	if err != nil {
		return Organization{}, err
	}
	return organization(q, id, star, tags, stamp)
}

func readFolders(ctx context.Context, tx *sql.Tx, uid string) ([]Folder, error) {
	result := []Folder{}
	folders, err := tx.QueryContext(ctx, "SELECT id,label,color,revision FROM qr_folders WHERE user_id=? ORDER BY name_key,id", uid)
	if err != nil {
		return nil, err
	}
	defer folders.Close()
	for folders.Next() {
		var f Folder
		if err = folders.Scan(&f.ID, &f.Label, &f.Color, &f.Revision); err != nil {
			return nil, err
		}
		result = append(result, f)
	}
	if err = folders.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

// Return just the options needed for one editor, in a single snapshot.
func (s *Store) FolderOptions(ctx context.Context, uid, id string) ([]Folder, *Organization, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback()
	folders, err := readFolders(ctx, tx, uid)
	if err != nil || id == "" {
		return folders, nil, err
	}
	q, err := qrDelDueno(ctx, tx, id, uid)
	if err != nil {
		return nil, nil, err
	}
	o, err := currentOrganization(ctx, tx, *q)
	if err != nil {
		return nil, nil, err
	}
	return folders, &o, nil
}

func (s *Store) ReadLibrary(ctx context.Context, uid string) (Library, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Library{}, err
	}
	defer tx.Rollback()
	lib := Library{Folders: []Folder{}, Entries: map[string]Organization{}}
	lib.Folders, err = readFolders(ctx, tx, uid)
	if err != nil {
		return Library{}, err
	}
	lib.Codes, err = listQR(ctx, tx, uid)
	if err != nil {
		return Library{}, err
	}
	// Load attachments in one pass. Do not load every logo to show a page.
	rows, err := tx.QueryContext(ctx, `SELECT l.qr_id,coalesce(l.folder_id,''),l.favorite,l.tags,l.stamp
 FROM qr_codes q JOIN qr_library l ON l.qr_id=q.id WHERE q.user_id=?`, uid)
	if err != nil {
		return Library{}, err
	}
	defer rows.Close()
	type entry struct {
		folderID, tags, stamp string
		star                  bool
	}
	values := make(map[string]entry, len(lib.Codes))
	for rows.Next() {
		var id string
		var v entry
		if err = rows.Scan(&id, &v.folderID, &v.star, &v.tags, &v.stamp); err != nil {
			return Library{}, err
		}
		values[id] = v
	}
	if err = rows.Err(); err != nil {
		return Library{}, err
	}
	for _, q := range lib.Codes {
		v, ok := values[q.ID]
		if !ok {
			v.tags = "[]"
		}
		o, e := organization(q.QR, v.folderID, v.star, v.tags, v.stamp)
		if e != nil {
			return Library{}, e
		}
		lib.Entries[q.ID] = o
	}
	return lib, nil
}

type Batch struct {
	Items []Reference `json:"items"`
	Op    string      `json:"op"`
	Value string      `json:"value,omitempty"`
	Tags  []string    `json:"tags,omitempty"`
	Apply bool        `json:"apply"`
}
type Outcome struct {
	ID     string          `json:"id"`
	Result string          `json:"result"`
	Style  json.RawMessage `json:"style,omitempty"`
}

func nextTags(existing, added []string) []string {
	result := append([]string{}, existing...)
	for _, tag := range added {
		found := false
		for _, k := range result {
			if strings.EqualFold(k, tag) {
				found = true
				break
			}
		}
		if !found {
			result = append(result, tag)
		}
	}
	return result
}
func prepareBatch(q QR, o *Organization, b Batch, now time.Time) string {
	switch b.Op {
	case "download", "assets":
		return "ok"
	case "move":
		if o.FolderID == b.Value {
			return "already"
		}
		o.FolderID = b.Value
	case "tag":
		next := nextTags(o.Tags, b.Tags)
		if len(next) > 12 {
			return "invalid"
		}
		if len(next) == len(o.Tags) {
			return "already"
		}
		o.Tags = next
	case "star", "unstar":
		if o.Favorite == (b.Op == "star") {
			return "already"
		}
		o.Favorite = b.Op == "star"
	case "pause", "resume":
		if q.Type != "dynamic" {
			return "fixed"
		}
		if q.ExpiresAt != nil && !q.ExpiresAt.After(now) {
			return "renewFirst"
		}
		if q.IsActive == (b.Op == "resume") {
			return "already"
		}
	case "assign":
		if (q.Campaign == nil && b.Value == "") || (q.Campaign != nil && *q.Campaign == b.Value) {
			return "already"
		}
	default:
		return "invalid"
	}
	return "ok"
}

// Batch processes only explicit id/revision pairs, never a query reconstructed
// after selection. A stale or ineligible row is reported, a storage error rolls
// the entire request back. There is deliberately no delete operation.
func (s *Store) LibraryBatch(ctx context.Context, uid string, b Batch) ([]Outcome, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if b.Op == "move" {
		if err = checkFolder(ctx, tx, uid, b.Value); err != nil {
			return nil, err
		}
	}
	now := s.now().UTC()
	results := make([]Outcome, len(b.Items))
	for i, ref := range b.Items {
		out := &results[i]
		out.ID = ref.ID
		q, err := qrDelDueno(ctx, tx, ref.ID, uid)
		if errors.Is(err, ErrNoEncontrado) {
			out.Result = "notFound"
			continue
		}
		if err != nil {
			return nil, err
		}
		o, err := currentOrganization(ctx, tx, *q)
		if err != nil {
			return nil, err
		}
		if ref.Revision != o.Revision {
			out.Result = "changed"
			continue
		}
		out.Result = prepareBatch(*q, &o, b, now)
		if out.Result != "ok" {
			continue
		}
		if b.Op == "assets" {
			var style string
			err = tx.QueryRowContext(ctx, "SELECT style FROM qr_designs WHERE qr_id=?", q.ID).Scan(&style)
			if err == nil {
				if !json.Valid([]byte(style)) {
					out.Result = "unreadable"
				} else {
					out.Style = json.RawMessage(style)
				}
			} else if !errors.Is(err, sql.ErrNoRows) {
				return nil, err
			}
			continue
		}
		if !b.Apply || b.Op == "download" {
			continue
		}
		switch b.Op {
		case "pause", "resume":
			_, err = tx.ExecContext(ctx, "UPDATE qr_codes SET is_active=?,updated_at=? WHERE id=? AND user_id=?", boolAEntero(b.Op == "resume"), segundos(now), q.ID, uid)
		case "assign":
			_, err = tx.ExecContext(ctx, "UPDATE qr_codes SET campaign=NULLIF(?,''),updated_at=? WHERE id=? AND user_id=?", b.Value, segundos(now), q.ID, uid)
		}
		if err != nil {
			return nil, err
		}
		if err = saveOrganization(ctx, tx, q.ID, o); err != nil {
			return nil, err
		}
	}
	if b.Apply {
		if err = tx.Commit(); err != nil {
			return nil, err
		}
	}
	return results, nil
}
