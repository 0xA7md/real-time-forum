package api

import (
	"encoding/json"
	"net/http"
	"strconv"

	"real-time-forum/db"
)

type followRequest struct {
	TargetID int    `json:"target_id"`
	Action   string `json:"action"` // follow or unfollow
}

// FollowHandler handles follow/unfollow actions.
func FollowHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var req followRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	if req.TargetID <= 0 {
		http.Error(w, "Invalid target", http.StatusBadRequest)
		return
	}

	if req.Action == "unfollow" {
		err = db.Unfollow(userID, req.TargetID)
	} else {
		err = db.Follow(userID, req.TargetID)
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	isFollowing, _ := db.IsFollowing(userID, req.TargetID)
	followersCount, _ := db.FollowersCount(req.TargetID)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"is_following":    isFollowing,
		"followers_count": followersCount,
	})
}

// FollowersListHandler returns followers for a user.
func FollowersListHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	targetID, err := parseUserQuery(r, userID)
	if err != nil {
		http.Error(w, "Invalid user id", http.StatusBadRequest)
		return
	}

	followers, err := db.FollowersList(targetID)
	if err != nil {
		http.Error(w, "Failed to load followers", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(simplifyUsers(followers))
}

// FollowingListHandler returns following list for a user.
func FollowingListHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	targetID, err := parseUserQuery(r, userID)
	if err != nil {
		http.Error(w, "Invalid user id", http.StatusBadRequest)
		return
	}

	following, err := db.FollowingList(targetID)
	if err != nil {
		http.Error(w, "Failed to load following", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(simplifyUsers(following))
}

// parseUserQuery chooses a target user ID from ?userId or defaults to viewer.
func parseUserQuery(r *http.Request, viewerID int) (int, error) {
	q := r.URL.Query()
	if id := q.Get("userId"); id != "" {
		v, err := strconv.Atoi(id)
		if err != nil || v <= 0 {
			return 0, err
		}
		return v, nil
	}
	return viewerID, nil
}
