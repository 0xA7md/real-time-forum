package db

import (
	"errors"
	"log"
)

// Follow creates a follower relationship.
func Follow(followerID, followeeID int) error {
	if followerID <= 0 || followeeID <= 0 || followerID == followeeID {
		return errors.New("invalid follow request")
	}

	_, err := DB.Exec(`
        INSERT OR IGNORE INTO followers (Follower_ID, Followee_ID)
        VALUES (?, ?)
    `, followerID, followeeID)
	if err != nil {
		log.Println("follow insert error:", err)
		return errors.New("failed to follow")
	}
	return nil
}

// Unfollow removes a follower relationship.
func Unfollow(followerID, followeeID int) error {
	if followerID <= 0 || followeeID <= 0 || followerID == followeeID {
		return errors.New("invalid unfollow request")
	}

	_, err := DB.Exec(`
        DELETE FROM followers
        WHERE Follower_ID = ? AND Followee_ID = ?
    `, followerID, followeeID)
	if err != nil {
		log.Println("unfollow delete error:", err)
		return errors.New("failed to unfollow")
	}
	return nil
}

func IsFollowing(followerID, followeeID int) (bool, error) {
	if followerID <= 0 || followeeID <= 0 || followerID == followeeID {
		return false, errors.New("invalid follow check")
	}

	var count int
	err := DB.QueryRow(`
        SELECT COUNT(1)
        FROM followers
        WHERE Follower_ID = ? AND Followee_ID = ?
    `, followerID, followeeID).Scan(&count)
	if err != nil {
		log.Println("is following query error:", err)
		return false, errors.New("failed to check follow")
	}
	return count > 0, nil
}

func FollowersCount(userID int) (int, error) {
	var count int
	err := DB.QueryRow(`
        SELECT COUNT(1)
        FROM followers
        WHERE Followee_ID = ?
    `, userID).Scan(&count)
	if err != nil {
		log.Println("followers count error:", err)
		return 0, errors.New("failed to count followers")
	}
	return count, nil
}

func FollowingCount(userID int) (int, error) {
	var count int
	err := DB.QueryRow(`
        SELECT COUNT(1)
        FROM followers
        WHERE Follower_ID = ?
    `, userID).Scan(&count)
	if err != nil {
		log.Println("following count error:", err)
		return 0, errors.New("failed to count following")
	}
	return count, nil
}

func FollowersList(userID int) ([]User, error) {
	rows, err := DB.Query(`
        SELECT u.User_ID, u.nickname, u.email, u.age, u.gender, u.first_name, u.last_name
        FROM followers f
        JOIN users u ON f.Follower_ID = u.User_ID
        WHERE f.Followee_ID = ?
        ORDER BY f.Created_At DESC
    `, userID)
	if err != nil {
		log.Println("followers list error:", err)
		return nil, errors.New("failed to fetch followers")
	}
	defer rows.Close()

	var list []User
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.User_ID, &u.Nickname, &u.Email, &u.Age, &u.Gender, &u.FirstName, &u.LastName); err != nil {
			log.Println("followers scan error:", err)
			continue
		}
		list = append(list, u)
	}
	return list, nil
}

func FollowingList(userID int) ([]User, error) {
	rows, err := DB.Query(`
        SELECT u.User_ID, u.nickname, u.email, u.age, u.gender, u.first_name, u.last_name
        FROM followers f
        JOIN users u ON f.Followee_ID = u.User_ID
        WHERE f.Follower_ID = ?
        ORDER BY f.Created_At DESC
    `, userID)
	if err != nil {
		log.Println("following list error:", err)
		return nil, errors.New("failed to fetch following")
	}
	defer rows.Close()

	var list []User
	for rows.Next() {
		var u User
		if err := rows.Scan(&u.User_ID, &u.Nickname, &u.Email, &u.Age, &u.Gender, &u.FirstName, &u.LastName); err != nil {
			log.Println("following scan error:", err)
			continue
		}
		list = append(list, u)
	}
	return list, nil
}
