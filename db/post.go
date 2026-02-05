package db

import (
	"errors"
	"log"
	"strings"
	"unicode"
	"unicode/utf8"
)

type Post struct {
	PostID        int
	UserID        int
	Nickname      string
	Title         string
	Content       string
	Category      string
	CreatedAt     string
	UpdatedAt     string
	Likes         int
	Dislikes      int
	CommentsCount int
}

var allowedPostCategories = map[string]struct{}{
	"general":       {},
	"technology":    {},
	"gaming":        {},
	"sports":        {},
	"entertainment": {},
	"other":         {},
}

func normalizePostContent(content string) string {
	// Keep internal newlines, but normalize Windows newlines and strip trailing whitespace/newlines.
	content = strings.ReplaceAll(content, "\r\n", "\n")
	content = strings.TrimRightFunc(content, func(r rune) bool {
		return unicode.IsSpace(r)
	})
	return content
}

func AddPost(userID int, title, content, category string) error {
	title = strings.TrimSpace(title)
	content = normalizePostContent(content)
	category = strings.ToLower(strings.TrimSpace(category))
	if strings.ContainsAny(title, "<>") || strings.ContainsAny(content, "<>") {
		return errors.New("HTML tags are not allowed")
	}

	if title == "" {
		return errors.New("title is required")
	}
	if utf8.RuneCountInString(title) > 50 {
		return errors.New("title must be 50 characters or less")
	}
	if strings.TrimSpace(content) == "" {
		return errors.New("the post is empty")
	}
	if utf8.RuneCountInString(content) > 5000 {
		return errors.New("content must be 5000 characters or less")
	}
	if _, ok := allowedPostCategories[category]; !ok {
		return errors.New("invalid category")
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
		SELECT p.Post_ID, p.User_ID, u.Nickname, p.title, p.content, p.category, p.Created_At, p.Updated_At,
			(SELECT COUNT(1) FROM comments c WHERE c.post_id = p.Post_ID) AS comments_count
		FROM posts p
		JOIN users u ON u.User_ID = p.User_ID
		ORDER BY p.Created_At DESC
	`)
	if err != nil {
		log.Println("query posts error:", err)
		return nil, errors.New("failed to fetch posts")
	}
	defer rows.Close()

	var posts []Post
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.PostID, &post.UserID, &post.Nickname, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt, &post.CommentsCount); err != nil {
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
		SELECT p.Post_ID, p.User_ID, u.Nickname, p.title, p.content, p.category, p.Created_At, p.Updated_At,
			(SELECT COUNT(1) FROM comments c WHERE c.post_id = p.Post_ID) AS comments_count
		FROM posts p
		JOIN users u ON u.User_ID = p.User_ID
		WHERE p.Post_ID = ?
	`, postID).Scan(&post.PostID, &post.UserID, &post.Nickname, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt, &post.CommentsCount)

	if err != nil {
		log.Println("query post error:", err)
		return nil, errors.New("post not found")
	}

	return &post, nil
}

func GetPostsByUserID(userID int) ([]Post, error) {
	rows, err := DB.Query(`
		SELECT p.Post_ID, p.User_ID, u.Nickname, p.title, p.content, p.category, p.Created_At, p.Updated_At,
			(SELECT COUNT(1) FROM comments c WHERE c.post_id = p.Post_ID) AS comments_count
		FROM posts p
		JOIN users u ON u.User_ID = p.User_ID
		WHERE p.User_ID = ?
		ORDER BY p.Created_At DESC
	`, userID)
	if err != nil {
		log.Println("query user posts error:", err)
		return nil, errors.New("failed to fetch user posts")
	}
	defer rows.Close()

	var posts []Post
	for rows.Next() {
		var post Post
		if err := rows.Scan(&post.PostID, &post.UserID, &post.Nickname, &post.Title, &post.Content, &post.Category, &post.CreatedAt, &post.UpdatedAt, &post.CommentsCount); err != nil {
			log.Println("scan post error:", err)
			continue
		}
		posts = append(posts, post)
	}

	return posts, nil
}
