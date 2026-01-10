package api

import (
	"log"
	"net/http"

	"github.com/gorilla/websocket"
	"real-time-forum/db"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type wsMessage struct {
	Type     string `json:"type"` // reaction_update or post_created
	PostID   int    `json:"postId,omitempty"`
	Likes    int    `json:"likes,omitempty"`
	Dislikes int    `json:"dislikes,omitempty"`
	UserID   int    `json:"userId,omitempty"` // Which user made the reaction
	// For post_created type
	Post interface{} `json:"post,omitempty"`
}

var hub = newHub()

func WS(w http.ResponseWriter, r *http.Request) {
	// Require valid session to connect
	_, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	c, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("ws upgrade error:", err)
		return
	}

	hub.add(c)
	defer hub.remove(c)

	// Keep connection open; we don't need to read messages for now.
	for {
		if _, _, err := c.ReadMessage(); err != nil {
			return
		}
	}
}

type wsHub struct {
	clients map[*websocket.Conn]struct{}
	addCh   chan *websocket.Conn
	remCh   chan *websocket.Conn
	pubCh   chan wsMessage
}

func newHub() *wsHub {
	h := &wsHub{
		clients: map[*websocket.Conn]struct{}{},
		addCh:   make(chan *websocket.Conn),
		remCh:   make(chan *websocket.Conn),
		pubCh:   make(chan wsMessage, 32),
	}
	go h.run()
	return h
}

func (h *wsHub) run() {
	for {
		select {
		case c := <-h.addCh:
			h.clients[c] = struct{}{}
		case c := <-h.remCh:
			delete(h.clients, c)
			_ = c.Close()
		case msg := <-h.pubCh:
			for c := range h.clients {
				_ = c.WriteJSON(msg)
			}
		}
	}
}

func (h *wsHub) add(c *websocket.Conn)    { h.addCh <- c }
func (h *wsHub) remove(c *websocket.Conn) { h.remCh <- c }
func publish(msg wsMessage)               { hub.pubCh <- msg }
