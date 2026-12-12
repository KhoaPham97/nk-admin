import React, { useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Divider,
  IconButton, Stack, TextField, Typography,
} from "@mui/material";
import { CameraAlt, StopCircle, Search, Videocam, Replay, PlayArrow } from "@mui/icons-material";
import axios from "../../../../services/apiClient.js";
import { BASE_URL } from "../../../../api";

const MAX_SECONDS = 180;
const MAX_BYTES = 100 * 1024 * 1024;

export default function PackagingVideoPage() {
  const [tracking, setTracking] = useState("");
  const [order, setOrder] = useState(null);
  const [cameraError, setCameraError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [videoBlob, setVideoBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [message, setMessage] = useState("");
  const [playback, setPlayback] = useState({});
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startedAtRef = useRef(null);

  const token = () => localStorage.getItem("adminToken") || localStorage.getItem("accessToken") || "";
  const config = () => ({ headers: { Authorization: `Bearer ${token()}` } });

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const lookup = async () => {
    if (!tracking.trim()) return setMessage("Nhập hoặc quét mã vận đơn trước.");
    setBusy(true); setMessage(""); setOrder(null); setVideoBlob(null);
    try {
      const { data } = await axios.get(`${BASE_URL}/packaging-videos/lookup`, {
        ...config(), params: { trackingNumber: tracking.trim() },
      });
      setOrder(data.order);
      setMessage("");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không tìm thấy đơn hàng.");
    } finally { setBusy(false); }
  };

  const startCamera = async () => {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
    } catch (error) {
      setCameraError(error.name === "NotAllowedError"
        ? "Bạn chưa cấp quyền camera/micro. Hãy cho phép truy cập trong trình duyệt."
        : "Không mở được camera. Kiểm tra thiết bị hoặc dùng HTTPS.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const startRecording = async () => {
    if (!order) return;
    if (!streamRef.current) await startCamera();
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = ["video/mp4;codecs=h264,aac", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => window.MediaRecorder?.isTypeSupported(type));
    if (!mimeType) return setCameraError("Trình duyệt không hỗ trợ quay video. Hãy dùng Chrome, Edge hoặc Safari mới.");
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (event) => { if (event.data?.size) chunksRef.current.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setVideoBlob(blob); setPreviewUrl(URL.createObjectURL(blob));
    };
    recorderRef.current = recorder;
    startedAtRef.current = new Date();
    setSeconds(0); setRecording(true);
    recorder.start(1000);
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAtRef.current.getTime()) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) stopRecording();
    }, 500);
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setRecording(false);
  };

  const upload = async () => {
    if (!order || !videoBlob) return;
    if (videoBlob.size > MAX_BYTES) return setMessage("Video vượt quá 100 MB. Hãy quay lại ở độ phân giải thấp hơn.");
    setBusy(true); setMessage("Đang tải video lên kho bảo mật...");
    try {
      const { data: signed } = await axios.post(`${BASE_URL}/packaging-videos/upload-signature`, {
        platform: order.platform, orderId: order.orderId, trackingNumber: order.trackingNumber,
      }, config());
      const form = new FormData();
      form.append("file", videoBlob, `packing-${order.orderId}.webm`);
      form.append("api_key", signed.apiKey);
      form.append("timestamp", String(signed.timestamp));
      form.append("signature", signed.signature);
      form.append("folder", signed.folder);
      form.append("public_id", signed.publicId);
      form.append("access_mode", signed.accessMode);
      form.append("context", signed.context);
      const cloud = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/video/upload`, { method: "POST", body: form });
      const asset = await cloud.json();
      if (!cloud.ok) throw new Error(asset.error?.message || "Cloudinary từ chối video.");
      const { data: saved } = await axios.post(`${BASE_URL}/packaging-videos/complete`, {
        platform: order.platform, orderId: order.orderId, trackingNumber: order.trackingNumber,
        shopId: order.shopId, publicId: asset.public_id, recordedAt: startedAtRef.current?.toISOString(),
      }, config());
      setOrder((previous) => ({ ...previous, videos: [saved.video, ...(previous?.videos || [])] }));
      setVideoBlob(null); setPreviewUrl(""); setMessage("Đã lưu video và liên kết với đơn hàng.");
      stopCamera();
    } catch (error) {
      setMessage(error.response?.data?.message || error.message || "Tải video thất bại.");
    } finally { setBusy(false); }
  };

  const openPlayback = async (id) => {
    try {
      const { data } = await axios.get(`${BASE_URL}/packaging-videos/${id}/playback`, config());
      setPlayback((prev) => ({ ...prev, [id]: data.url }));
    } catch (error) { setMessage(error.response?.data?.message || "Không thể mở video."); }
  };

  const formatTime = (value) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

  return (
    <Box sx={{ maxWidth: 1100, mx: "auto" }}>
      <Stack spacing={2}>
        <Box>
          <Typography variant="h5" fontWeight={800}>Video đóng gói</Typography>
          <Typography color="text.secondary">Quét mã vận đơn, quay và lưu bằng chứng đóng gói tối đa 3 phút.</Typography>
        </Box>
        <Card variant="outlined"><CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <TextField fullWidth label="Mã vận đơn" value={tracking} onChange={(e) => setTracking(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && lookup()} placeholder="Quét barcode hoặc nhập mã vận đơn" />
            <Button variant="contained" startIcon={<Search />} onClick={lookup} disabled={busy} sx={{ minWidth: 130 }}>Tra cứu</Button>
          </Stack>
        </CardContent></Card>
        {message && <Alert severity={message.startsWith("Đã lưu") ? "success" : "info"}>{message}</Alert>}
        {order && <Card variant="outlined"><CardContent>
          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
              <Typography fontWeight={800}>Đơn {order.orderCode}</Typography>
              <Chip label={order.platform.toUpperCase()} color={order.platform === "shopee" ? "warning" : order.platform === "tiktok" ? "default" : "info"} />
            </Stack>
            <Typography variant="body2" color="text.secondary">Mã vận đơn: <b>{order.trackingNumber}</b></Typography>
            <Divider />
            {order.items?.map((item, index) => <Stack key={index} direction="row" justifyContent="space-between">
              <Typography variant="body2">{item.name}{item.variant ? ` · ${item.variant}` : ""}</Typography>
              <Typography variant="body2" fontWeight={700}>× {item.quantity}</Typography>
            </Stack>)}
          </Stack>
        </CardContent></Card>}
        {order && <Card variant="outlined"><CardContent>
          <Stack spacing={2}>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Typography fontWeight={800}>Camera đóng gói</Typography>
              <Chip color={recording ? "error" : "default"} label={recording ? `ĐANG QUAY · ${formatTime(seconds)}` : formatTime(seconds)} />
            </Stack>
            {previewUrl ? <Box component="video" src={previewUrl} controls playsInline sx={{ width: "100%", maxHeight: 520, bgcolor: "#111", borderRadius: 2 }} /> :
              <Box sx={{ bgcolor: "#101827", borderRadius: 2, overflow: "hidden", aspectRatio: "16 / 9", display: "grid", placeItems: "center" }}>
                <video ref={videoRef} muted playsInline autoPlay style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                {!streamRef.current && <Stack alignItems="center" spacing={1} sx={{ position: "absolute", color: "white" }}><Videocam /><Typography variant="body2">Camera chưa được bật</Typography></Stack>}
              </Box>}
            {cameraError && <Alert severity="warning">{cameraError}</Alert>}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              {!recording && !videoBlob && <Button variant="outlined" startIcon={<CameraAlt />} onClick={startCamera}>Mở camera</Button>}
              {!recording && !videoBlob && <Button variant="contained" color="error" startIcon={<Videocam />} onClick={startRecording}>Bắt đầu quay</Button>}
              {recording && <Button variant="contained" color="error" startIcon={<StopCircle />} onClick={stopRecording}>Dừng quay</Button>}
              {videoBlob && <Button variant="outlined" startIcon={<Replay />} onClick={() => { setVideoBlob(null); setPreviewUrl(""); }}>Quay lại</Button>}
              {videoBlob && <Button variant="contained" onClick={upload} disabled={busy}>{busy ? <CircularProgress size={20} color="inherit" /> : "Lưu video"}</Button>}
            </Stack>
            <Typography variant="caption" color="text.secondary">Giới hạn 180 giây · 100 MB. Hãy quay rõ mã vận đơn, sản phẩm, số lượng và kiện hàng đã niêm phong.</Typography>
          </Stack>
        </CardContent></Card>}
        {order?.videos?.length > 0 && <Card variant="outlined"><CardContent>
          <Typography fontWeight={800} mb={1}>Video đã lưu ({order.videos.length})</Typography>
          <Stack spacing={1}>
            {order.videos.map((item) => <Box key={item._id || item.id}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography variant="body2">{new Date(item.createdAt || item.recordedAt).toLocaleString("vi-VN")} · {formatTime(Math.round(item.durationSeconds))}</Typography>
                <Button size="small" startIcon={<PlayArrow />} onClick={() => openPlayback(item._id || item.id)}>Xem video</Button>
              </Stack>
              {playback[item._id || item.id] && <Box component="video" src={playback[item._id || item.id]} controls playsInline sx={{ width: "100%", mt: 1 }} />}
            </Box>)}
          </Stack>
        </CardContent></Card>}
      </Stack>
    </Box>
  );
}
