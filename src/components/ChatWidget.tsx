import { FC, useEffect, useMemo, useRef, useState } from "react";

import { io, Socket } from "socket.io-client";

const AI_CHAT_URL = "https://nkbike-ai.phamdangkhoa0403.workers.dev";
type AiChatMessage = { role: "user" | "assistant"; content: string };

import {
  getOrCreateConversation,
  getMessages,
  markChatRead,
  sendMessageApi,
  CHAT_SOCKET_URL,
  ChatMessage,
  ProductContext,
} from "../api/chatApi";

interface CustomerInfo {
  _id: string;
  name?: string;
  phone?: string;
  email?: string;
}

interface ChatWidgetProps {
  customerId?: string;
  customer?: CustomerInfo;

  // Sản phẩm đang xem
  product?: ProductContext;
}

// ======================================================
// TẠO MỘT OBJECT ID HỢP LỆ CHO GUEST
// ======================================================

const generateObjectId = () => {
  const cryptoObj = window.crypto || window.msCrypto;

  if (cryptoObj?.getRandomValues) {
    const bytes = new Uint8Array(12);

    cryptoObj.getRandomValues(bytes);

    return Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  // fallback
  return (Date.now().toString(16) + Math.random().toString(16).substring(2))
    .padEnd(24, "0")
    .substring(0, 24);
};

// ======================================================
// LẤY / TẠO GUEST ID
// ======================================================

const getGuestId = () => {
  const STORAGE_KEY = "nk_guest_chat_id";

  let guestId = localStorage.getItem(STORAGE_KEY);

  // Kiểm tra ObjectId 24 ký tự hex
  const isValidObjectId = /^[a-f\d]{24}$/i.test(guestId || "");

  if (!isValidObjectId) {
    guestId = generateObjectId();

    localStorage.setItem(STORAGE_KEY, guestId);
  }

  return guestId;
};

const ChatWidget: FC<ChatWidgetProps> = ({ customerId, customer, product }) => {
  const [open, setOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatMode, setChatMode] = useState<"ai" | "staff">("ai");
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiSending, setAiSending] = useState(false);

  const [input, setInput] = useState("");

  const [loading, setLoading] = useState(false);

  const [sending, setSending] = useState(false);

  const [typing, setTyping] = useState(false);

  const [unread, setUnread] = useState(0);

  const [selectedImages, setSelectedImages] = useState<string[]>([]);

  const socketRef = useRef<Socket | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ======================================================
  // CUSTOMER ID
  // ======================================================
  //
  // Ưu tiên:
  // 1. customerId truyền từ component
  // 2. customer._id
  // 3. localStorage customer
  // 4. guestId
  //
  // ======================================================

  const finalCustomerId = useMemo(() => {
    // Đăng nhập
    if (customerId) {
      return customerId;
    }

    if (customer?._id) {
      return customer._id;
    }

    try {
      const customerStorage = localStorage.getItem("customer");

      if (customerStorage) {
        const parsed = JSON.parse(customerStorage);

        const loggedCustomerId =
          parsed?._id || parsed?.id || parsed?.customerId;

        if (loggedCustomerId) {
          return loggedCustomerId;
        }
      }
    } catch (error) {
      console.error("Read customer storage error:", error);
    }

    // ==============================================
    // CHƯA ĐĂNG NHẬP -> GUEST
    // ==============================================

    return getGuestId();
  }, [customerId, customer?._id]);

  // ======================================================
  // KIỂM TRA KHÁCH ĐÃ ĐĂNG NHẬP HAY CHƯA
  // ======================================================

  const isGuest = useMemo(() => {
    try {
      const customerStorage = localStorage.getItem("customer");

      if (customerStorage) {
        const parsed = JSON.parse(customerStorage);

        if (parsed?._id || parsed?.id || parsed?.customerId) {
          return false;
        }
      }
    } catch {
      // ignore
    }

    return !customerId && !customer?._id;
  }, [customerId, customer?._id]);

  // ======================================================
  // SCROLL
  // ======================================================

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    }, 50);
  };

  // ======================================================
  // LOAD CONVERSATION
  // ======================================================

  const loadConversation = async () => {
    if (!finalCustomerId) {
      return;
    }

    try {
      setLoading(true);

      const response = await getOrCreateConversation(finalCustomerId, product);

      const conversation = response?.conversation;

      if (!conversation?._id) {
        throw new Error("Không nhận được conversation");
      }

      setConversationId(conversation._id);

      const messageResponse = await getMessages(conversation._id);

      const list = messageResponse?.messages || [];

      setMessages(list);

      await markChatRead(conversation._id, "customer").catch(() => {});

      setUnread(0);

      scrollToBottom();
    } catch (error: any) {
      console.error(
        "LOAD CUSTOMER CHAT ERROR:",
        error?.response?.data || error,
      );
    } finally {
      setLoading(false);
    }
  };

  // ======================================================
  // MỞ CHAT -> LOAD
  // ======================================================

  useEffect(() => {
    if (!open) {
      return;
    }

    loadConversation();
  }, [open, finalCustomerId]);

  // ======================================================
  // SOCKET
  // ======================================================

  useEffect(() => {
    const socket = io(CHAT_SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      reconnection: true,
    });

    socketRef.current = socket;

    // ----------------------------------------------------
    // CONNECT
    // ----------------------------------------------------

    socket.on("connect", () => {
      if (conversationId) {
        socket.emit("chat:join", {
          conversationId,
        });
      }
    });

    // ----------------------------------------------------
    // CONNECT ERROR
    // ----------------------------------------------------

    socket.on("connect_error", (error) => {
      console.error("❌ CUSTOMER SOCKET ERROR:", error.message);
    });

    // ----------------------------------------------------
    // NEW MESSAGE
    // ----------------------------------------------------

    socket.on("chat:new-message", (newMessage: ChatMessage) => {
      if (newMessage.conversationId !== conversationId) {
        return;
      }

      setMessages((prev) => {
        const exists = prev.some((item) => item._id === newMessage._id);

        if (exists) {
          return prev;
        }

        return [...prev, newMessage];
      });

      // Admin gửi
      if (newMessage.senderType === "admin") {
        if (open) {
          markChatRead(newMessage.conversationId, "customer").catch(() => {});

          setUnread(0);
        } else {
          setUnread((prev) => prev + 1);
        }
      }

      scrollToBottom();
    });

    // ----------------------------------------------------
    // TYPING
    // ----------------------------------------------------

    socket.on(
      "chat:typing",
      ({ conversationId: incomingConversationId, senderType }) => {
        if (
          incomingConversationId === conversationId &&
          senderType === "admin"
        ) {
          setTyping(true);
        }
      },
    );

    // ----------------------------------------------------
    // STOP TYPING
    // ----------------------------------------------------

    socket.on(
      "chat:stop-typing",
      ({ conversationId: incomingConversationId, senderType }) => {
        if (
          incomingConversationId === conversationId &&
          senderType === "admin"
        ) {
          setTyping(false);
        }
      },
    );

    // ----------------------------------------------------
    // CLOSED
    // ----------------------------------------------------

    socket.on("chat:closed", ({ conversationId: closedConversationId }) => {
      if (closedConversationId === conversationId) {
        setConversationId(null);
        setMessages([]);
        setTyping(false);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [conversationId, open]);

  // ======================================================
  // JOIN ROOM KHI CÓ CONVERSATION
  // ======================================================

  useEffect(() => {
    if (socketRef.current && conversationId) {
      socketRef.current.emit("chat:join", {
        conversationId,
      });
    }
  }, [conversationId]);

  // ======================================================
  // SEND MESSAGE
  // ======================================================

  const handleSend = async () => {
    const message = input.trim();

    if (chatMode === "ai") {
      if (!message || aiSending) return;

      const productHint = product?.name
        ? `\nSản phẩm khách đang xem: ${product.name}${product.code ? ` (mã ${product.code})` : ""}.`
        : "";
      const question = `${message}${productHint}`;
      setAiMessages((current) => [...current, { role: "user", content: question }]);
      setInput("");
      setAiSending(true);
      scrollToBottom();

      try {
        const response = await fetch(`${AI_CHAT_URL}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: question, history: aiMessages }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data?.error || data?.message || `AI trả về lỗi HTTP ${response.status}`);
        }
        const answer = data?.answer ?? data?.response ?? data?.result?.answer ?? data?.text ?? data?.message;
        if (typeof answer !== "string" || !answer.trim()) {
          throw new Error("AI chưa trả về nội dung hợp lệ.");
        }
        setAiMessages((current) => [...current, { role: "assistant", content: answer.trim() }]);
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Không thể kết nối trợ lý AI.";
        setAiMessages((current) => [...current, {
          role: "assistant",
          content: `Xin lỗi, hiện chưa thể kết nối AI (${detail}). Bạn có thể chuyển sang tab Nhân viên để được hỗ trợ.`,
        }]);
      } finally {
        setAiSending(false);
        scrollToBottom();
      }
      return;
    }

    if (!conversationId || !finalCustomerId || sending) {
      return;
    }

    if (!message && selectedImages.length === 0 && !product?.productId) {
      return;
    }

    try {
      setSending(true);

      const response = await sendMessageApi(conversationId, {
        senderType: "customer",

        // Guest cũng dùng ID riêng
        senderId: finalCustomerId,

        message,

        images: selectedImages,

        product: product || {},
      });

      // API thành công ->
      // hiện ngay trên màn hình
      if (response?.message) {
        setMessages((prev) => {
          const exists = prev.some((item) => item._id === response.message._id);

          if (exists) {
            return prev;
          }

          return [...prev, response.message];
        });
      }

      setInput("");

      setSelectedImages([]);

      socketRef.current?.emit("chat:stop-typing", {
        conversationId,
        senderType: "customer",
      });

      scrollToBottom();
    } catch (error: any) {
      console.error("CUSTOMER SEND ERROR:", error?.response?.data || error);
    } finally {
      setSending(false);
    }
  };

  // ======================================================
  // TYPING
  // ======================================================

  const handleTyping = (value: string) => {
    setInput(value);

    if (chatMode === "ai" || !conversationId) {
      return;
    }

    socketRef.current?.emit("chat:typing", {
      conversationId,
      senderType: "customer",
    });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("chat:stop-typing", {
        conversationId,
        senderType: "customer",
      });
    }, 800);
  };

  // ======================================================
  // IMAGE SELECT
  // ======================================================

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);

    if (!files.length) {
      return;
    }

    const maxImages = 4 - selectedImages.length;

    const selectedFiles = files.slice(0, maxImages);

    selectedFiles.forEach((file) => {
      if (file.size > 2 * 1024 * 1024) {
        alert(`Ảnh ${file.name} vượt quá 2MB`);

        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result !== "string") {
          return;
        }

        setSelectedImages((prev) => [...prev, reader.result as string]);
      };

      reader.readAsDataURL(file);
    });

    event.target.value = "";
  };

  // ======================================================
  // REMOVE IMAGE
  // ======================================================

  const removeImage = (index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
  };

  // ======================================================
  // TOGGLE CHAT
  // ======================================================

  const toggleChat = () => {
    const next = !open;

    setOpen(next);

    if (next && conversationId) {
      markChatRead(conversationId, "customer").catch(() => {});

      setUnread(0);
    }
  };

  // ======================================================
  // KHÔNG CÒN return null KHI CHƯA LOGIN
  // ======================================================

  return (
    <>
      {/* ==================================================
          CHAT BUTTON
      ================================================== */}

      {!open && (
        <button
          type="button"
          onClick={toggleChat}
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            width: 60,
            height: 60,
            borderRadius: "50%",
            border: "none",
            background: "linear-gradient(135deg,#111827,#2563eb)",
            color: "#fff",
            fontSize: 25,
            cursor: "pointer",
            zIndex: 9999,
            boxShadow: "0 8px 30px rgba(0,0,0,.2)",
          }}
        >
          💬
          {unread > 0 && (
            <span
              style={{
                position: "absolute",
                top: -3,
                right: -2,
                minWidth: 20,
                height: 20,
                padding: "0 5px",
                borderRadius: 10,
                background: "#ef4444",
                color: "#fff",
                fontSize: 11,
                fontWeight: 700,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      )}

      {/* ==================================================
          CHAT BOX
      ================================================== */}

      {open && (
        <div
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            width: 380,
            height: 580,
            maxWidth: "calc(100vw - 32px)",
            maxHeight: "calc(100vh - 32px)",
            background: "#fff",
            borderRadius: 18,
            overflow: "hidden",
            boxShadow: "0 15px 60px rgba(0,0,0,.22)",
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* ==================================================
              HEADER
          ================================================== */}

          <div
            style={{
              height: 70,
              background: "linear-gradient(135deg,#111827,#2563eb)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 16px",
              flexShrink: 0,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                Nhật Khang Bike
              </div>

              <div
                style={{
                  fontSize: 12,
                  opacity: 0.85,
                  marginTop: 3,
                }}
              >
                {isGuest
                  ? "Tư vấn nhanh • Không cần đăng nhập"
                  : "Tư vấn phụ tùng & xe"}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                background: "rgba(255,255,255,.15)",
                border: "none",
                color: "#fff",
                width: 34,
                height: 34,
                borderRadius: 10,
                cursor: "pointer",
                fontSize: 20,
              }}
            >
              ×
            </button>
          </div>

          <div style={{ display: "flex", gap: 6, padding: "9px 12px", background: "#fff", borderBottom: "1px solid #e5e7eb" }}>
            <button type="button" onClick={() => setChatMode("ai")} style={{ flex: 1, border: 0, borderRadius: 9, padding: "8px 6px", background: chatMode === "ai" ? "#dbeafe" : "#f1f5f9", color: chatMode === "ai" ? "#1d4ed8" : "#475569", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>✨ Hỏi AI</button>
            <button type="button" onClick={() => setChatMode("staff")} style={{ flex: 1, border: 0, borderRadius: 9, padding: "8px 6px", background: chatMode === "staff" ? "#dbeafe" : "#f1f5f9", color: chatMode === "staff" ? "#1d4ed8" : "#475569", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>💬 Nhân viên</button>
          </div>

          {/* ==================================================
              MESSAGES
          ================================================== */}

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: 14,
              background: "#f5f7fb",
            }}
          >
            {chatMode === "ai" ? (
              <>
                <div style={{ maxWidth: "88%", background: "#fff", border: "1px solid #e2e8f0", borderRadius: "14px 14px 14px 4px", padding: "10px 12px", color: "#1e293b", fontSize: 13, lineHeight: 1.5, marginBottom: 10 }}>
                  Xin chào! Tôi là trợ lý AI Nhật Khang Bike. Tôi có thể tư vấn phụ tùng xe đạp, xe điện, xe ba gác và giúp bạn chọn sản phẩm phù hợp. Nếu cần nhân viên hỗ trợ, hãy chuyển sang tab Nhân viên.
                </div>
                {aiMessages.map((item, index) => (
                  <div key={index} style={{ display: "flex", justifyContent: item.role === "user" ? "flex-end" : "flex-start", marginBottom: 10 }}>
                    <div style={{ maxWidth: "88%", whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: item.role === "user" ? "#2563eb" : "#fff", color: item.role === "user" ? "#fff" : "#111827", border: item.role === "assistant" ? "1px solid #e2e8f0" : "none", borderRadius: item.role === "user" ? "15px 15px 4px 15px" : "15px 15px 15px 4px", padding: "9px 12px", fontSize: 13, lineHeight: 1.5 }}>
                      {item.content}
                    </div>
                  </div>
                ))}
                {aiSending && <div style={{ fontSize: 12, color: "#64748b" }}>AI đang tư vấn...</div>}
              </>
            ) : (
              <>
            {loading && (
              <div
                style={{
                  textAlign: "center",
                  color: "#64748b",
                  padding: 30,
                }}
              >
                Đang tải cuộc trò chuyện...
              </div>
            )}

            {!loading && messages.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  color: "#64748b",
                  padding: "50px 20px",
                }}
              >
                <div
                  style={{
                    fontSize: 40,
                    marginBottom: 10,
                  }}
                >
                  👋
                </div>

                <div
                  style={{
                    fontWeight: 700,
                    color: "#111827",
                    marginBottom: 6,
                  }}
                >
                  Xin chào!
                </div>

                <div
                  style={{
                    fontSize: 13,
                    lineHeight: 1.6,
                  }}
                >
                  Bạn chưa cần đăng nhập. Hãy gửi câu hỏi, Nhật Khang Bike sẽ tư
                  vấn cho bạn.
                </div>
              </div>
            )}

            {messages.map((item) => {
              const isCustomer = item.senderType === "customer";

              return (
                <div
                  key={item._id}
                  style={{
                    display: "flex",
                    justifyContent: isCustomer ? "flex-end" : "flex-start",
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      maxWidth: "82%",
                    }}
                  >
                    {/* PRODUCT */}

                    {item.product?.productId && (
                      <div
                        style={{
                          background: "#fff",
                          border: "1px solid #e5e7eb",
                          borderRadius: 12,
                          padding: 8,
                          marginBottom: 5,
                        }}
                      >
                        {item.product.image && (
                          <img
                            src={item.product.image}
                            alt={item.product.name || "product"}
                            style={{
                              width: "100%",
                              height: 120,
                              objectFit: "contain",
                              borderRadius: 8,
                              background: "#f8fafc",
                            }}
                          />
                        )}

                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            marginTop: 6,
                          }}
                        >
                          {item.product.name}
                        </div>

                        {item.product.code && (
                          <div
                            style={{
                              fontSize: 11,
                              color: "#64748b",
                            }}
                          >
                            Mã: {item.product.code}
                          </div>
                        )}

                        {item.product.price !== undefined &&
                          Number(item.product.price) > 0 && (
                            <div
                              style={{
                                fontSize: 11,
                                color: "#2563eb",
                                fontWeight: 700,
                                marginTop: 4,
                              }}
                            >
                              {Number(item.product.price).toLocaleString(
                                "vi-VN",
                              )}{" "}
                              đ
                            </div>
                          )}
                      </div>
                    )}

                    {/* IMAGES */}

                    {item.images?.map((image, index) => (
                      <img
                        key={`${item._id}-${index}`}
                        src={image}
                        alt="chat"
                        style={{
                          maxWidth: "100%",
                          maxHeight: 220,
                          objectFit: "contain",
                          display: "block",
                          marginBottom: 5,
                          borderRadius: 10,
                        }}
                      />
                    ))}

                    {/* TEXT */}

                    {item.message && (
                      <div
                        style={{
                          background: isCustomer ? "#2563eb" : "#fff",
                          color: isCustomer ? "#fff" : "#111827",
                          padding: "9px 12px",
                          borderRadius: isCustomer
                            ? "15px 15px 4px 15px"
                            : "15px 15px 15px 4px",
                          fontSize: 13,
                          lineHeight: 1.5,
                          boxShadow: isCustomer
                            ? "none"
                            : "0 1px 4px rgba(0,0,0,.06)",
                          wordBreak: "break-word",
                        }}
                      >
                        {item.message}
                      </div>
                    )}

                    {/* TIME */}

                    <div
                      style={{
                        fontSize: 9,
                        color: "#94a3b8",
                        marginTop: 3,
                        textAlign: isCustomer ? "right" : "left",
                      }}
                    >
                      {new Date(item.createdAt).toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              );
            })}

            {typing && (
              <div
                style={{
                  fontSize: 12,
                  color: "#64748b",
                }}
              >
                Admin đang nhập...
              </div>
            )}

              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* ==================================================
              SELECTED IMAGES
          ================================================== */}

          {selectedImages.length > 0 && (
            <div
              style={{
                display: "flex",
                gap: 6,
                padding: "8px 10px",
                borderTop: "1px solid #e5e7eb",
                overflowX: "auto",
              }}
            >
              {selectedImages.map((image, index) => (
                <div
                  key={index}
                  style={{
                    position: "relative",
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={image}
                    alt="preview"
                    style={{
                      width: 55,
                      height: 55,
                      objectFit: "cover",
                      borderRadius: 8,
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    style={{
                      position: "absolute",
                      top: -5,
                      right: -5,
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      border: "none",
                      background: "#ef4444",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ==================================================
              INPUT
          ================================================== */}

          <div
            style={{
              padding: 10,
              borderTop: "1px solid #e5e7eb",
              background: "#fff",
              flexShrink: 0,
            }}
          >
            {product?.productId && (
              <div
                style={{
                  background: "#eff6ff",
                  color: "#1d4ed8",
                  padding: "7px 9px",
                  borderRadius: 8,
                  fontSize: 11,
                  marginBottom: 8,
                }}
              >
                Đang hỏi: <b>{product.name}</b>
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: 7,
                alignItems: "flex-end",
              }}
            >
              {chatMode === "staff" && <label
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: "#f1f5f9",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: 18,
                  flexShrink: 0,
                }}
              >
                📷
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handleImageSelect}
                />
              </label>}

              <textarea
                value={input}
                onChange={(e) => handleTyping(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();

                    handleSend();
                  }
                }}
                placeholder={chatMode === "ai" ? "Hỏi AI về phụ tùng, cách chọn linh kiện..." : "Nhắn tin cho nhân viên..."}
                rows={1}
                style={{
                  flex: 1,
                  resize: "none",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: "9px 11px",
                  outline: "none",
                  fontSize: 13,
                  minHeight: 38,
                  maxHeight: 80,
                }}
              />

              <button
                type="button"
                onClick={handleSend}
                disabled={
                  (chatMode === "ai" ? aiSending : sending) ||
                  (chatMode === "ai"
                    ? !input.trim()
                    : !input.trim() && selectedImages.length === 0 && !product?.productId)
                }
                style={{
                  width: 38,
                  height: 38,
                  border: "none",
                  borderRadius: 10,
                  background: (chatMode === "ai" ? aiSending : sending) ? "#94a3b8" : "#2563eb",
                  color: "#fff",
                  cursor: (chatMode === "ai" ? aiSending : sending) ? "default" : "pointer",
                  fontSize: 16,
                  flexShrink: 0,
                }}
              >
                ➤
              </button>
            </div>

            <div
              style={{
                marginTop: 5,
                fontSize: 9,
                color: "#94a3b8",
              }}
            >
              {chatMode === "ai" ? "AI tư vấn tự động • Enter để gửi" : "Nhân viên hỗ trợ • Enter để gửi"}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ChatWidget;
