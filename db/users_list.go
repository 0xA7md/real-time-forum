package db

import (
	"errors"
	"log"
)

type SimpleUser struct {
	ID       int    `json:"id"`
	Nickname string `json:"nickname"`
}

func ListUsers() ([]SimpleUser, error) {
	if DB == nil {
		return nil, errors.New("db not initialized")
	}

	// Sort users alphabetically (for the general users list)
	rows, err := DB.Query(`SELECT User_ID, nickname FROM users ORDER BY nickname COLLATE NOCASE ASC`)
	if err != nil {
		log.Println("ListUsers query error:", err)
		return nil, errors.New("failed to fetch users")
	}
	defer rows.Close()

	out := []SimpleUser{}
	for rows.Next() {
		var u SimpleUser
		if err := rows.Scan(&u.ID, &u.Nickname); err != nil {
			continue
		}
		out = append(out, u)
	}
	return out, nil
}

// ListUsersSortedByLastMessage returns users sorted by last message timestamp
// Users with recent messages appear first, users with no messages sort alphabetically
func ListUsersSortedByLastMessage(viewerID int) ([]SimpleUser, error) {
	if DB == nil {
		return nil, errors.New("db not initialized")
	}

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
			SELECT dm.DM_ID, dm.Created_At, dm.Sender_ID, dm.Receiver_ID
			FROM direct_messages dm
			JOIN conv c ON c.last_dm_id = dm.DM_ID
		)
		SELECT
			u.User_ID,
			u.Nickname
		FROM users u
		LEFT JOIN conv c ON c.other_id = u.User_ID
		LEFT JOIN last_msg lm ON (lm.Sender_ID = ? AND lm.Receiver_ID = u.User_ID) OR (lm.Sender_ID = u.User_ID AND lm.Receiver_ID = ?)
		WHERE u.User_ID != ?
		ORDER BY 
			CASE WHEN lm.DM_ID IS NULL THEN 1 ELSE 0 END ASC,
			CASE WHEN lm.DM_ID IS NOT NULL THEN lm.DM_ID END DESC,
			CASE WHEN lm.DM_ID IS NULL THEN u.Nickname END COLLATE NOCASE ASC
	`, viewerID, viewerID, viewerID, viewerID, viewerID, viewerID)
	if err != nil {
		log.Println("ListUsersSortedByLastMessage query error:", err)
		return nil, errors.New("failed to fetch users")
	}
	defer rows.Close()

	out := []SimpleUser{}
	for rows.Next() {
		var u SimpleUser
		if err := rows.Scan(&u.ID, &u.Nickname); err != nil {
			continue
		}
		out = append(out, u)
	}
	return out, nil
}
