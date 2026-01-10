package db

import (
	"errors"
	"log"
)

type Post struct {
	PostID    int
	UserID    int
	Title     string
	Content   string
	Category  string
	CreatedAt string
	UpdatedAt string
	Likes     int
	Dislikes  int
}

func AddPost(userID int, title, content, category string) error {
	if title == "" || content == "" {
		return errors.New("title and content are required")
	}

	if userID <= 0 {
		return errors.New("invalid user ID")
	}

	_, err := DB.Exec(`
		INSERT INTO posts (User_ID, title, content, category)
		VALUES (?, ?, ?, ?)
	`, userID, title, content, category)

	if err != nil {
		log.Println("insert post error:", err)
		return errors.New("failed to create post")
	}

	return nil
}

func GetAllPosts() ([]Post, error) {
	rows, err := DB.Query(`
		SELECT Post_ID, User_ID, title, content, category, Created_At, Updated_At
		FROM posts
		ORDER BY Created_At DESC
	`)
	if err != nil {
		log.Println("query posts error:", err)
		return nil, errors.New("failed to fetch posts")
	}
	defer rows.Close()

	var posts []Post
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.PostID, &post.UserID, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt); err != nil {
			log.Println("scan post error:", err)
			continue
		}

		likes, dislikes, err := GetReactionCounts(post.PostID)
		if err == nil {
			post.Likes = likes
			post.Dislikes = dislikes
		}

		posts = append(posts, post)
	}

	return posts, nil
}

func GetPostByID(postID int) (*Post, error) {
	var post Post
	err := DB.QueryRow(`
		SELECT Post_ID, User_ID, title, content, category, Created_At, Updated_At
		FROM posts
		WHERE Post_ID = ?
	`, postID).Scan(&post.PostID, &post.UserID, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt)

	if err != nil {
		log.Println("query post error:", err)
		return nil, errors.New("post not found")
	}

	return &post, nil
}

func GetPostsByUserID(userID int) ([]Post, error) {
	rows, err := DB.Query(`
		SELECT Post_ID, User_ID, title, content, category, Created_At, Updated_At
		FROM posts
		WHERE User_ID = ?
		ORDER BY Created_At DESC
	`, userID)
	if err != nil {
		log.Println("query user posts error:", err)
		return nil, errors.New("failed to fetch user posts")
	}
	defer rows.Close()

	var posts []Post
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.PostID, &post.UserID, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt); err != nil {
			log.Println("scan post error:", err)
			continue
		}
		posts = append(posts, post)
	}

	return posts, nil
}
