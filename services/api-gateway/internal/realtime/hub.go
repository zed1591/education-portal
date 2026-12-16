package realtime

import (
	"encoding/json"
	"sync"
	"time"
)

// AdminAuditChannel is the hub topic that broadcasts real-time audit logs and security alerts to Admin streams.
const AdminAuditChannel = "__admin_audit__"

// Event represents a real-time Server-Sent Event pushed to connected users.
type Event struct {
	ID        string      `json:"id,omitempty"`
	Type      string      `json:"type"`
	Title     string      `json:"title,omitempty"`
	Body      string      `json:"body,omitempty"`
	Data      interface{} `json:"data,omitempty"`
	Timestamp string      `json:"timestamp"`
}

// Hub manages per-user SSE subscriber channels and optional cross-replica relay.
type Hub struct {
	mu            sync.RWMutex
	subscribers   map[string]map[chan []byte]struct{}
	remotePublish func(userID string, payload []byte) error
}

func NewHub() *Hub {
	return &Hub{
		subscribers: make(map[string]map[chan []byte]struct{}),
	}
}

// SetRemotePublisher installs a cluster broadcast hook (e.g. Postgres LISTEN/NOTIFY).
func (h *Hub) SetRemotePublisher(fn func(userID string, payload []byte) error) {
	if h == nil {
		return
	}
	h.mu.Lock()
	h.remotePublish = fn
	h.mu.Unlock()
}

func (h *Hub) Subscribe(userID string) (<-chan []byte, func()) {
	ch := make(chan []byte, 16)
	h.mu.Lock()
	if h.subscribers[userID] == nil {
		h.subscribers[userID] = make(map[chan []byte]struct{})
	}
	h.subscribers[userID][ch] = struct{}{}
	h.mu.Unlock()

	var once sync.Once
	unsubscribe := func() {
		once.Do(func() {
			h.mu.Lock()
			if subs, ok := h.subscribers[userID]; ok {
				delete(subs, ch)
				if len(subs) == 0 {
					delete(h.subscribers, userID)
				}
			}
			close(ch)
			h.mu.Unlock()
		})
	}
	return ch, unsubscribe
}

func (h *Hub) Publish(userID string, event Event) {
	if h == nil || userID == "" {
		return
	}
	if event.Timestamp == "" {
		event.Timestamp = time.Now().UTC().Format(time.RFC3339)
	}
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}

	h.mu.RLock()
	remote := h.remotePublish
	h.mu.RUnlock()

	if remote != nil {
		if err := remote(userID, payload); err == nil {
			return
		}
	}
	h.DeliverLocal(userID, payload)
}

// DeliverLocal pushes an already-marshaled SSE payload to subscribers on this instance.
func (h *Hub) DeliverLocal(userID string, payload []byte) {
	if h == nil || userID == "" {
		return
	}

	h.mu.RLock()
	defer h.mu.RUnlock()

	for ch := range h.subscribers[userID] {
		select {
		case ch <- payload:
		default:
			// Drop if subscriber buffer is full to prevent slow clients from blocking callers.
		}
	}
}

func (h *Hub) SubscriberCount(userID string) int {
	if h == nil {
		return 0
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.subscribers[userID])
}
