package db

import (
	"database/sql"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() {
	var err error
	DB, err = sql.Open("sqlite3", "./forum.db")
	if err != nil {
		log.Println("Failed to open database:", err)
		return
	} else {
		log.Println("Database opened successfully")
	}

	if err = DB.Ping(); err != nil {
		log.Println("Failed to connect to database:", err)
		return
	} else {
		log.Println("Database connection successful")
	}

	createTables()
}
func createTables() {
	query := `
	CREATE TABLE IF NOT EXISTS users (
		User_ID INTEGER PRIMARY KEY AUTOINCREMENT,
		nickname TEXT UNIQUE,
		email TEXT UNIQUE,
		password TEXT,
		age INTEGER,
		gender TEXT,
		first_name TEXT,
		last_name TEXT
	);
	CREATE TABLE IF NOT EXISTS sessions (
	Session_ID INTEGER PRIMARY KEY AUTOINCREMENT,
	Valid BOOLEAN,
	User_ID INTEGER NOT NULL,
	Session_Token TEXT NOT NULL UNIQUE,
	Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
	Expires_At DATETIME,
	FOREIGN KEY (User_ID) REFERENCES users(User_ID)
	);
	CREATE TABLE IF NOT EXISTS posts (
	Post_ID INTEGER PRIMARY KEY AUTOINCREMENT,
	User_ID INTEGER NOT NULL,
	title TEXT NOT NULL,
	content TEXT NOT NULL,
	category TEXT,
	Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
	Updated_At DATETIME DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (User_ID) REFERENCES users(User_ID)
	);
	CREATE TABLE IF NOT EXISTS post_reactions (
		Reaction_ID INTEGER PRIMARY KEY AUTOINCREMENT,
		User_ID INTEGER NOT NULL,
		Post_ID INTEGER NOT NULL,
		reaction INTEGER NOT NULL,
		Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(User_ID, Post_ID),
		FOREIGN KEY (User_ID) REFERENCES users(User_ID),
		FOREIGN KEY (Post_ID) REFERENCES posts(Post_ID)
	);
	CREATE TABLE IF NOT EXISTS comments (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		post_id INTEGER NOT NULL,
		user_id INTEGER NOT NULL,
		content TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (post_id) REFERENCES posts(Post_ID),
		FOREIGN KEY (user_id) REFERENCES users(User_ID)
	);
	CREATE INDEX IF NOT EXISTS idx_comments_post_id_created_at ON comments(post_id, created_at);

	-- Per-comment reactions
	CREATE TABLE IF NOT EXISTS comment_reactions (
		Reaction_ID INTEGER PRIMARY KEY AUTOINCREMENT,
		User_ID INTEGER NOT NULL,
		Comment_ID INTEGER NOT NULL,
		reaction INTEGER NOT NULL,
		Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(User_ID, Comment_ID),
		FOREIGN KEY (User_ID) REFERENCES users(User_ID),
		FOREIGN KEY (Comment_ID) REFERENCES comments(id)
	);
	CREATE INDEX IF NOT EXISTS idx_comment_reactions_comment_id ON comment_reactions(Comment_ID);

	-- Followers system
	CREATE TABLE IF NOT EXISTS followers (
		Follower_ID INTEGER NOT NULL,
		Followee_ID INTEGER NOT NULL,
		Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
		UNIQUE(Follower_ID, Followee_ID),
		FOREIGN KEY (Follower_ID) REFERENCES users(User_ID),
		FOREIGN KEY (Followee_ID) REFERENCES users(User_ID)
	);
	CREATE INDEX IF NOT EXISTS idx_followers_followee ON followers(Followee_ID);
	CREATE INDEX IF NOT EXISTS idx_followers_follower ON followers(Follower_ID);

	-- Direct messages
	CREATE TABLE IF NOT EXISTS direct_messages (
		DM_ID INTEGER PRIMARY KEY AUTOINCREMENT,
		Sender_ID INTEGER NOT NULL,
		Receiver_ID INTEGER NOT NULL,
		Content TEXT NOT NULL,
		Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (Sender_ID) REFERENCES users(User_ID),
		FOREIGN KEY (Receiver_ID) REFERENCES users(User_ID)
	);
	CREATE INDEX IF NOT EXISTS idx_dm_sender_receiver_id ON direct_messages(Sender_ID, Receiver_ID, DM_ID);
	CREATE INDEX IF NOT EXISTS idx_dm_receiver_sender_id ON direct_messages(Receiver_ID, Sender_ID, DM_ID);
	`
	_, err := DB.Exec(query)
	if err != nil {
		log.Println("Error creating tables:", err)
	} else {
		log.Println("Tables created or already exist")
	}
}
