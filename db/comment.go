package db

import (
	"errors"
	"log"
	"strings"
)

type Comment struct {
	ID        int    `json:"id"`
	PostID    int    `json:"post_id"`
	UserID    int    `json:"user_id"`
	UserName  string `json:"user_name"`
	Content   string `json:"content"`
	CreatedAt string `json:"created_at"`
	Likes     int    `json:"likes"`
	Dislikes  int    `json:"dislikes"`
}

func AddComment(postID, userID int, content string) (*Comment, error) {
	content = strings.TrimSpace(content)
	if postID <= 0 {
		return nil, errors.New("invalid post_id")
	}
	if userID <= 0 {
		return nil, errors.New("invalid user")
	}
	if content == "" {
		return nil, errors.New("content is required")
	}

	res, err := DB.Exec(`
		INSERT INTO comments (post_id, user_id, content)
		VALUES (?, ?, ?)
	`, postID, userID, content)
	if err != nil {
		log.Println("insert comment error:", err)
		return nil, errors.New("failed to create comment")
	}

	id64, _ := res.LastInsertId()
	id := int(id64)

	var c Comment
	err = DB.QueryRow(`
		SELECT
			c.id,
			c.post_id,
			c.user_id,
			COALESCE(NULLIF(TRIM(u.nickname), ''), NULLIF(TRIM(u.email), ''), 'user' || u.User_ID) AS user_name,
			c.content,
			c.created_at
		FROM comments c
		JOIN users u ON u.User_ID = c.user_id
		WHERE c.id = ?
	`, id).Scan(&c.ID, &c.PostID, &c.UserID, &c.UserName, &c.Content, &c.CreatedAt)
	if err != nil {
		log.Println("fetch created comment error:", err)
		return nil, errors.New("failed to create comment")
	}

	return &c, nil
}

func GetCommentsByPostID(postID int) ([]Comment, error) {
	if postID <= 0 {
		return nil, errors.New("invalid post_id")
	}

	rows, err := DB.Query(`
		SELECT
			c.id,
			c.post_id,
			c.user_id,
			COALESCE(NULLIF(TRIM(u.nickname), ''), NULLIF(TRIM(u.email), ''), 'user' || u.User_ID) AS user_name,
			c.content,
			c.created_at
		FROM comments c
		JOIN users u ON u.User_ID = c.user_id
		WHERE c.post_id = ?
		ORDER BY c.created_at ASC
	`, postID)
	if err != nil {
		log.Println("query comments error:", err)
		return nil, errors.New("failed to fetch comments")
	}
	defer rows.Close()

	var out []Comment
	for rows.Next() {
		var c Comment
		if err := rows.Scan(&c.ID, &c.PostID, &c.UserID, &c.UserName, &c.Content, &c.CreatedAt); err != nil {
			log.Println("scan comment error:", err)
			continue
		}

		likes, dislikes, rerr := GetCommentReactionCounts(c.ID)
		if rerr == nil {
			c.Likes = likes
			c.Dislikes = dislikes
		}

		out = append(out, c)
	}
	return out, nil
}

// Comment reactions

func GetCommentReaction(userID, commentID int) (int, error) {
	var reaction int
	err := DB.QueryRow(`SELECT reaction FROM comment_reactions WHERE User_ID = ? AND Comment_ID = ?`, userID, commentID).Scan(&reaction)
	if err != nil {
		return 0, err
	}
	return reaction, nil
}

func ToggleCommentReaction(userID, commentID int, reaction int) (likes int, dislikes int, err error) {
	if userID <= 0 || commentID <= 0 {
		return 0, 0, errors.New("invalid user or comment")
	}
	if reaction != -1 && reaction != 0 && reaction != 1 {
		return 0, 0, errors.New("invalid reaction")
	}

	if reaction == 0 {
		_, err = DB.Exec(`DELETE FROM comment_reactions WHERE User_ID = ? AND Comment_ID = ?`, userID, commentID)
		if err != nil {
			log.Println("delete comment reaction error:", err)
			return 0, 0, errors.New("failed to update reaction")
		}
	} else {
		_, err = DB.Exec(`
			INSERT INTO comment_reactions (User_ID, Comment_ID, reaction)
			VALUES (?, ?, ?)
			ON CONFLICT(User_ID, Comment_ID) DO UPDATE SET reaction = excluded.reaction
		`, userID, commentID, reaction)
		if err != nil {
			log.Println("upsert comment reaction error:", err)
			return 0, 0, errors.New("failed to update reaction")
		}
	}

	likes, dislikes, err = GetCommentReactionCounts(commentID)
	return
}

func GetCommentReactionCounts(commentID int) (likes int, dislikes int, err error) {
	if commentID <= 0 {
		return 0, 0, errors.New("invalid comment")
	}

	err = DB.QueryRow(`
		SELECT
			COALESCE(SUM(CASE WHEN reaction = 1 THEN 1 ELSE 0 END), 0) AS likes,
			COALESCE(SUM(CASE WHEN reaction = -1 THEN 1 ELSE 0 END), 0) AS dislikes
		FROM comment_reactions
		WHERE Comment_ID = ?
	`, commentID).Scan(&likes, &dislikes)
	if err != nil {
		log.Println("count comment reactions error:", err)
		return 0, 0, errors.New("failed to count reactions")
	}
	return likes, dislikes, nil
}
