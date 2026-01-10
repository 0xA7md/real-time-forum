package api

import (
	"encoding/json"
	"net/http"

	"real-time-forum/db"
)

type reactionInput struct {
	PostID   int `json:"postId"`
	Reaction int `json:"reaction"` // 1 like, -1 dislike, 0 clear
}

func ReactToPost(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var in reactionInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	current, cerr := db.GetUserReaction(userID, in.PostID)
	if cerr == nil {
		// If user clicked the same reaction again, clear it
		if (current == 1 && in.Reaction == 1) || (current == -1 && in.Reaction == -1) {
			in.Reaction = 0
		}
	}

	likes, dislikes, err := db.ToggleReaction(userID, in.PostID, in.Reaction)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Broadcast to all connected clients with userID info
	publish(wsMessage{Type: "reaction_update", PostID: in.PostID, Likes: likes, Dislikes: dislikes, UserID: userID})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"postId":    in.PostID,
		"likes":     likes,
		"dislikes":  dislikes,
		"reaction":  in.Reaction,
		"userId":    userID,
	})
}
