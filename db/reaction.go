package db

import (
	"errors"
	"log"
)

// ToggleReaction creates/updates a user's reaction to a post.
// reaction must be 1 (like) or -1 (dislike). Passing 0 clears reaction.
func ToggleReaction(userID, postID int, reaction int) (likes int, dislikes int, err error) {
	if userID <= 0 || postID <= 0 {
		return 0, 0, errors.New("invalid user or post")
	}
	if reaction != -1 && reaction != 0 && reaction != 1 {
		return 0, 0, errors.New("invalid reaction")
	}

	// Upsert reaction
	if reaction == 0 {
		_, err = DB.Exec(`DELETE FROM post_reactions WHERE User_ID = ? AND Post_ID = ?`, userID, postID)
		if err != nil {
			log.Println("delete reaction error:", err)
			return 0, 0, errors.New("failed to update reaction")
		}
	} else {
		_, err = DB.Exec(`
			INSERT INTO post_reactions (User_ID, Post_ID, reaction)
			VALUES (?, ?, ?)
			ON CONFLICT(User_ID, Post_ID) DO UPDATE SET reaction = excluded.reaction
		`, userID, postID, reaction)
		if err != nil {
			log.Println("upsert reaction error:", err)
			return 0, 0, errors.New("failed to update reaction")
		}
	}

	likes, dislikes, err = GetReactionCounts(postID)
	return
}

func GetReactionCounts(postID int) (likes int, dislikes int, err error) {
	if postID <= 0 {
		return 0, 0, errors.New("invalid post")
	}

	err = DB.QueryRow(`
		SELECT
			COALESCE(SUM(CASE WHEN reaction = 1 THEN 1 ELSE 0 END), 0) AS likes,
			COALESCE(SUM(CASE WHEN reaction = -1 THEN 1 ELSE 0 END), 0) AS dislikes
		FROM post_reactions
		WHERE Post_ID = ?
	`, postID).Scan(&likes, &dislikes)
	if err != nil {
		log.Println("count reactions error:", err)
		return 0, 0, errors.New("failed to count reactions")
	}
	return likes, dislikes, nil
}

func GetUserReaction(userID, postID int) (int, error) {
	var reaction int
	err := DB.QueryRow(`SELECT reaction FROM post_reactions WHERE User_ID = ? AND Post_ID = ?`, userID, postID).Scan(&reaction)
	if err != nil {
		return 0, err
	}
	return reaction, nil
}
