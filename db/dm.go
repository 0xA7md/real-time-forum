package db

import (
	"errors"
	"log"
	"strings"
)

type DMMessage struct {
	ID         int    `json:"id"`
	SenderID   int    `json:"senderId"`
	SenderNick string `json:"senderNick"`
	ReceiverID int    `json:"receiverId"`
	Content    string `json:"content"`
	CreatedAt  string `json:"createdAt"`
}

type DMUserRow struct {
	UserID      int    `json:"userId"`
	Nickname    string `json:"nickname"`
	LastMessage string `json:"lastMessage"`
	LastAt      string `json:"lastAt"`
}

func InsertDM(senderID, receiverID int, content string) (*DMMessage, error) {
	if senderID <= 0 || receiverID <= 0 {
		return nil, errors.New("invalid user")
	}
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, errors.New("content required")
	}
	if strings.ContainsAny(content, "<>") {
		return nil, errors.New("HTML tags are not allowed")
	}

	res, err := DB.Exec(`
		INSERT INTO direct_messages (Sender_ID, Receiver_ID, Content)
		VALUES (?, ?, ?)
	`, senderID, receiverID, content)
	if err != nil {
		log.Println("insert dm error:", err)
		return nil, errors.New("failed to send")
	}
	id64, _ := res.LastInsertId()

	// Fetch back with sender nickname (for UI)
	var msg DMMessage
	err = DB.QueryRow(`
		SELECT dm.DM_ID, dm.Sender_ID, u.Nickname, dm.Receiver_ID, dm.Content, dm.Created_At
		FROM direct_messages dm
		JOIN users u ON u.User_ID = dm.Sender_ID
		WHERE dm.DM_ID = ?
	`, int(id64)).Scan(&msg.ID, &msg.SenderID, &msg.SenderNick, &msg.ReceiverID, &msg.Content, &msg.CreatedAt)
	if err != nil {
		log.Println("select dm error:", err)
		// still return minimal
		return &DMMessage{ID: int(id64), SenderID: senderID, ReceiverID: receiverID, Content: content}, nil
	}

	return &msg, nil
}

func GetDMLast10(viewerID, otherID int, beforeID int) ([]DMMessage, error) {
	if viewerID <= 0 || otherID <= 0 {
		return nil, errors.New("invalid user")
	}

	// Pagination: if beforeID > 0 fetch messages with id < beforeID
	whereBefore := ""
	args := []any{viewerID, otherID, otherID, viewerID}
	if beforeID > 0 {
		whereBefore = " AND dm.DM_ID < ?"
		args = append(args, beforeID)
	}
	args = append(args, 10)

	q := `
		SELECT dm.DM_ID, dm.Sender_ID, u.Nickname, dm.Receiver_ID, dm.Content, dm.Created_At
		FROM direct_messages dm
		JOIN users u ON u.User_ID = dm.Sender_ID
		WHERE ((dm.Sender_ID = ? AND dm.Receiver_ID = ?) OR (dm.Sender_ID = ? AND dm.Receiver_ID = ?))` + whereBefore + `
		ORDER BY dm.DM_ID DESC
		LIMIT ?
	`

	rows, err := DB.Query(q, args...)
	if err != nil {
		log.Println("GetDMLast10 query error:", err)
		return nil, errors.New("failed to load messages")
	}
	defer rows.Close()

	msgs := []DMMessage{}
	for rows.Next() {
		var m DMMessage
		if err := rows.Scan(&m.ID, &m.SenderID, &m.SenderNick, &m.ReceiverID, &m.Content, &m.CreatedAt); err != nil {
			continue
		}
		msgs = append(msgs, m)
	}

	// We selected DESC for pagination; UI wants ASC.
	for i, j := 0, len(msgs)-1; i < j; i, j = i+1, j-1 {
		msgs[i], msgs[j] = msgs[j], msgs[i]
	}

	return msgs, nil
}

// DMUserListSorted returns all users with ordering:
// 1) users with DM history ordered by last message desc
// 2) users with no messages ordered by nickname asc
func DMUserListSorted(viewerID int) ([]DMUserRow, error) {
	if viewerID <= 0 {
		return nil, errors.New("invalid user")
	}

	rows, err := DB.Query(`
		WITH conv AS (
			SELECT
				CASE WHEN Sender_ID = ? THEN Receiver_ID ELSE Sender_ID END AS other_id,
				MAX(DM_ID) AS last_dm_id
			FROM direct_messages
			WHERE Sender_ID = ? OR Receiver_ID = ?
			GROUP BY other_id
		), last_msg AS (
			SELECT dm.DM_ID, dm.Content, dm.Created_At, dm.Sender_ID, dm.Receiver_ID
			FROM direct_messages dm
			JOIN conv c ON c.last_dm_id = dm.DM_ID
		)
		SELECT
			u.User_ID,
			u.Nickname,
			COALESCE(lm.Content, '') AS last_message,
			COALESCE(lm.Created_At, '') AS last_at,
			CASE WHEN lm.DM_ID IS NULL THEN 1 ELSE 0 END AS no_messages
		FROM users u
		LEFT JOIN conv c ON c.other_id = u.User_ID
		LEFT JOIN last_msg lm ON (lm.Sender_ID = ? AND lm.Receiver_ID = u.User_ID) OR (lm.Sender_ID = u.User_ID AND lm.Receiver_ID = ?)
		WHERE u.User_ID != ?
		ORDER BY no_messages ASC,
			CASE WHEN no_messages = 0 THEN lm.DM_ID END DESC,
			CASE WHEN no_messages = 1 THEN u.Nickname END COLLATE NOCASE ASC
	`, viewerID, viewerID, viewerID, viewerID, viewerID, viewerID)
	if err != nil {
		log.Println("DMUserListSorted query error:", err)
		return nil, errors.New("failed to load users")
	}
	defer rows.Close()

	out := []DMUserRow{}
	for rows.Next() {
		var it DMUserRow
		var noMsg int
		if err := rows.Scan(&it.UserID, &it.Nickname, &it.LastMessage, &it.LastAt, &noMsg); err != nil {
			continue
		}
		out = append(out, it)
	}
	return out, nil
}
