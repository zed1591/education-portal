package realtime

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

const pgNotifyChannel = "portal_notifications"

type relayEnvelope struct {
	UserID  string          `json:"userId"`
	Payload json.RawMessage `json:"payload"`
}

// StartPostgresRelay wires Hub.Publish across multiple API replicas via PostgreSQL LISTEN/NOTIFY.
func StartPostgresRelay(ctx context.Context, hub *Hub, pool *pgxpool.Pool) {
	if hub == nil || pool == nil {
		return
	}

	hub.SetRemotePublisher(func(userID string, payload []byte) error {
		env, err := json.Marshal(relayEnvelope{
			UserID:  userID,
			Payload: json.RawMessage(payload),
		})
		if err != nil {
			return err
		}
		pubCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_, err = pool.Exec(pubCtx, `SELECT pg_notify($1, $2)`, pgNotifyChannel, string(env))
		return err
	})

	go func() {
		for {
			if ctx.Err() != nil {
				return
			}
			if err := runRelayLoop(ctx, hub, pool); err != nil && ctx.Err() == nil {
				log.Printf("realtime relay reconnecting: %v", err)
				select {
				case <-time.After(2 * time.Second):
				case <-ctx.Done():
					return
				}
			}
		}
	}()
}

func runRelayLoop(ctx context.Context, hub *Hub, pool *pgxpool.Pool) error {
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, "LISTEN "+pgNotifyChannel); err != nil {
		return err
	}

	for {
		notification, err := conn.Conn().WaitForNotification(ctx)
		if err != nil {
			return err
		}
		var env relayEnvelope
		if err := json.Unmarshal([]byte(notification.Payload), &env); err != nil {
			continue
		}
		if env.UserID != "" && len(env.Payload) > 0 {
			hub.DeliverLocal(env.UserID, env.Payload)
		}
	}
}
