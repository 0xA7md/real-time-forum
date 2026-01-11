package api

import (
	"encoding/json"
	"net/http"
	"strconv"

	"real-time-forum/db"
)

type createCommentInput struct {
	PostID  int    `json:"post_id"`
	Content string `json:"content"`
}

type commentReactionInput struct {
	CommentID int `json:"commentId"`
	Reaction  int `json:"reaction"` // 1 like, -1 dislike, 0 clear
}

func Comments(w http.ResponseWriter, r *http.Request) {
	// Route sub-actions via query param for minimal change
	// POST /api/comments?action=react
	if r.Method == http.MethodPost && r.URL.Query().Get("action") == "react" {
		reactToComment(w, r)
		return
	}

	switch r.Method {
	case http.MethodGet:
		getComments(w, r)
		return
	case http.MethodPost:
		createComment(w, r)
		return
	default:
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
}

func getComments(w http.ResponseWriter, r *http.Request) {
	postIDStr := r.URL.Query().Get("post_id")
	if postIDStr == "" {
		http.Error(w, "post_id is required", http.StatusBadRequest)
		return
	}

	postID, err := strconv.Atoi(postIDStr)
	if err != nil || postID <= 0 {
		http.Error(w, "invalid post_id", http.StatusBadRequest)
		return
	}

	comments, err := db.GetCommentsByPostID(postID)
	if err != nil {
		http.Error(w, "Failed to fetch comments", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(comments)
}

func createComment(w http.ResponseWriter, r *http.Request) {
	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var in createCommentInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	created, err := db.AddComment(in.PostID, userID, in.Content)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(created)
}

func reactToComment(w http.ResponseWriter, r *http.Request) {
	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var in commentReactionInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	current, cerr := db.GetCommentReaction(userID, in.CommentID)
	if cerr == nil {
		if (current == 1 && in.Reaction == 1) || (current == -1 && in.Reaction == -1) {
			in.Reaction = 0
		}
	}

	likes, dislikes, err := db.ToggleCommentReaction(userID, in.CommentID, in.Reaction)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"commentId": in.CommentID,
		"likes":     likes,
		"dislikes":  dislikes,
		"reaction":  in.Reaction,
	})
}
