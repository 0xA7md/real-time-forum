package api

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"real-time-forum/db"
)

type dmSendInput struct {
	UserID  int    `json:"userId"`
	Content string `json:"content"`
}

// DMUsers returns all users ordered by last DM; new users (no DMs) are alphabetical.
func DMUsers(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	viewerID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	list, err := db.DMUserListSorted(viewerID)
	if err != nil {
		http.Error(w, "Failed to load users", http.StatusInternalServerError)
		return
	}

	out := make([]map[string]any, 0, len(list))
	for _, u := range list {
		out = append(out, map[string]any{
			"userId":      u.UserID,
			"nickname":    u.Nickname,
			"lastMessage": u.LastMessage,
			"lastAt":      u.LastAt,
			"online":      liveUserOnline(u.UserID),
		})
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(out)
}

// DMHistory returns the last 10 messages. Use beforeId to paginate older.
func DMHistory(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	viewerID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	otherStr := r.URL.Query().Get("userId")
	otherID, err := strconv.Atoi(otherStr)
	if err != nil || otherID <= 0 {
		http.Error(w, "Invalid userId", http.StatusBadRequest)
		return
	}

	beforeID := 0
	if b := r.URL.Query().Get("beforeId"); b != "" {
		if v, err := strconv.Atoi(b); err == nil && v > 0 {
			beforeID = v
		}
	}

	msgs, err := db.GetDMLast10(viewerID, otherID, beforeID)
	if err != nil {
		http.Error(w, "Failed to load messages", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"userId":   otherID,
		"online":   liveUserOnline(otherID),
		"messages": msgs,
		"hasMore":  len(msgs) == 10,
		"nextBefore": func() int {
			if len(msgs) == 0 {
				return 0
			}
			return msgs[0].ID // oldest id in this batch
		}(),
	})
}

// DMSend sends a message only if receiver is online.
func DMSend(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	senderID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	var in dmSendInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}
	in.Content = strings.TrimSpace(in.Content)
	if in.UserID <= 0 || in.Content == "" {
		http.Error(w, "userId and content are required", http.StatusBadRequest)
		return
	}
	if strings.ContainsAny(in.Content, "<>") {
		http.Error(w, "HTML tags are not allowed", http.StatusBadRequest)
		return
	}

	if !liveUserOnline(in.UserID) {
		http.Error(w, "User is offline", http.StatusForbidden)
		return
	}

	msg, err := db.InsertDM(senderID, in.UserID, in.Content)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Send realtime DM to receiver (and echo to sender)
	publish(wsMessage{Type: "dm_message", ToUserID: in.UserID, FromUserID: senderID, DM: msg})

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(msg)
}
