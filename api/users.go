package api

import (
	"encoding/json"
	"net/http"

	"real-time-forum/db"
)

// UsersList returns all users (id + nickname) for authenticated users.
func UsersList(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	viewerID, err := db.GetUserID(r)
	if err != nil || viewerID <= 0 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Sort by last DM for this viewer; users with no messages sort alphabetically.
	users, err := db.ListUsersSortedByLastMessage(viewerID)
	if err != nil {
		http.Error(w, "Failed to load users", http.StatusInternalServerError)
		return
	}

	// Attach online bytes from websocket presence
	out := make([]map[string]any, 0, len(users))
	for _, u := range users {
		out = append(out, map[string]any{
			"id":       u.ID,
			"nickname": u.Nickname,
			"online":   liveUserOnline(u.ID),
		})
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(out)
}
