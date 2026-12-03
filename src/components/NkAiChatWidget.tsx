import React, { useMemo, useState } from "react";

type ChatRole = "user" | "assistant";
type ChatMessage = { role: ChatRole; content: string };

type Props = { mode?: "storefront" | "admin" };

const AI_URL = "https://nkbike-ai.phamdangkhoa0403.workers.dev";

export default function NkAiChatWidget({ mode = "storefront" }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const isAdmin = mode === "admin";

  const greeting = useMemo(
    () =>
      isAdmin
        ? "Xin chào! Tôi là trợ lý AI Nhật Khang Bike. Bạn cần hướng dẫn thao tác quản trị, sản phẩm hay quy trình kho hàng?"
        : "Xin chào! Tôi là trợ lý AI Nhật Khang Bike. Bạn đang tìm phụ tùng xe đạp, xe điện hay xe ba gác?",
    [isAdmin],
  );

  const send = async () => {
    const question = input.trim();
    if (!question || sending) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: isAdmin
        ? `[HỖ TRỢ NHÂN VIÊN QUẢN TRỊ NK ADMIN] ${question}`
        : question,
    };
    const nextMessages = [...messages, userMessage];

    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      const response = await fetch(`${AI_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, history: messages }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || data?.message || `AI trả về lỗi HTTP ${response.status}`);
      }

      const answer =
        data?.answer ??
        data?.response ??
        data?.result?.answer ??
        data?.text ??
        data?.message;

      if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("AI chưa trả về nội dung. Kiểm tra định dạng phản hồi của Worker.");
      }

      setMessages((current) => [...current, { role: "assistant", content: answer.trim() }]);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Không thể kết nối trợ lý AI.";
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `Xin lỗi, hiện chưa thể kết nối AI. ${message}. Bạn có thể thử lại sau.`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const panelTitle = isAdmin ? "Trợ lý AI quản trị" : "Trợ lý AI Nhật Khang Bike";

  return (
    <>
      {!open && (
        <button
          type="button"
          aria-label="Mở trợ lý AI"
          onClick={() => setOpen(true)}
          style={{
            position: "fixed",
            right: isAdmin ? 24 : "auto",
            left: isAdmin ? "auto" : 24,
            bottom: 24,
            zIndex: 9998,
            width: 58,
            height: 58,
            border: 0,
            borderRadius: "50%",
            color: "#fff",
            background: "linear-gradient(135deg,#075985,#2563eb)",
            boxShadow: "0 8px 26px rgba(37,99,235,.35)",
            cursor: "pointer",
            fontSize: 25,
          }}
        >
          ✨
        </button>
      )}

      {open && (
        <section
          aria-label={panelTitle}
          style={{
            position: "fixed",
            right: isAdmin ? 20 : "auto",
            left: isAdmin ? "auto" : 20,
            bottom: 20,
            zIndex: 10000,
            width: 370,
            maxWidth: "calc(100vw - 24px)",
            height: 520,
            maxHeight: "calc(100vh - 40px)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            borderRadius: 18,
            background: "#fff",
            boxShadow: "0 16px 55px rgba(15,23,42,.25)",
            border: "1px solid #dbeafe",
            fontFamily: "Arial, sans-serif",
          }}
        >
          <header
            style={{
              padding: "15px 16px",
              color: "#fff",
              background: "linear-gradient(135deg,#0f172a,#1d4ed8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{panelTitle}</div>
              <div style={{ fontSize: 11, opacity: 0.85, marginTop: 4 }}>
                {isAdmin ? "Hỗ trợ công việc nội bộ" : "Tư vấn phụ tùng • Đã chạy phải chất"}
              </div>
            </div>
            <button
              type="button"
              aria-label="Đóng trợ lý AI"
              onClick={() => setOpen(false)}
              style={{
                border: 0,
                borderRadius: 8,
                width: 32,
                height: 32,
                color: "#fff",
                background: "rgba(255,255,255,.16)",
                cursor: "pointer",
                fontSize: 20,
              }}
            >
              ×
            </button>
          </header>

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: 14,
              background: "#f8fafc",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                alignSelf: "flex-start",
                maxWidth: "88%",
                background: "#fff",
                border: "1px solid #e2e8f0",
                borderRadius: "14px 14px 14px 4px",
                padding: "10px 12px",
                color: "#1e293b",
                fontSize: 13,
                lineHeight: 1.5,
              }}
            >
              {greeting}
            </div>
            {messages.map((message, index) => (
              <div
                key={index}
                style={{
                  alignSelf: message.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "88%",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  background: message.role === "user" ? "#2563eb" : "#fff",
                  color: message.role === "user" ? "#fff" : "#1e293b",
                  border: message.role === "assistant" ? "1px solid #e2e8f0" : "none",
                  borderRadius:
                    message.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                  padding: "10px 12px",
                  fontSize: 13,
                  lineHeight: 1.5,
                }}
              >
                {message.content}
              </div>
            ))}
            {sending && (
              <div style={{ color: "#64748b", fontSize: 12 }}>AI đang trả lời...</div>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
            style={{
              display: "flex",
              gap: 8,
              padding: 12,
              borderTop: "1px solid #e2e8f0",
              background: "#fff",
            }}
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={isAdmin ? "Nhập nội dung cần hỗ trợ..." : "Bạn cần tư vấn phụ tùng gì?"}
              aria-label="Tin nhắn gửi trợ lý AI"
              style={{
                flex: 1,
                minWidth: 0,
                border: "1px solid #cbd5e1",
                borderRadius: 10,
                padding: "11px 12px",
                outline: "none",
                fontSize: 13,
              }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              style={{
                border: 0,
                borderRadius: 10,
                padding: "0 15px",
                color: "#fff",
                background: sending || !input.trim() ? "#94a3b8" : "#2563eb",
                cursor: sending || !input.trim() ? "not-allowed" : "pointer",
                fontWeight: 700,
              }}
            >
              Gửi
            </button>
          </form>
          <div style={{ padding: "0 12px 9px", color: "#94a3b8", fontSize: 10, background: "#fff" }}>
            AI có thể trả lời chưa chính xác. Vui lòng xác nhận thông tin quan trọng với Nhật Khang Bike.
          </div>
        </section>
      )}
    </>
  );
}
