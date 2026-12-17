import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Collapse, Grid, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { Refresh, ExpandMore, ExpandLess } from "@mui/icons-material";
import { shopeeApi } from "../../shopee/services/shopeeApi";
import shopeeAutoReviewApi from "../../shopee/services/shopeeAutoReviewApi";

const labels = { running: "Đang chạy", success: "Thành công", partial: "Có lỗi", failed: "Thất bại", skipped: "Bỏ qua", blocked: "Bị chặn" };
const dateText = (value) => value ? new Date(value).toLocaleString("vi-VN", { hour12: false }) : "Chưa có";
const jsonText = (value) => JSON.stringify(value, null, 2);

export default function CronManagementPage() {
  const [status, setStatus] = useState(null);
  const [stock, setStock] = useState(null);
  const [stockSync, setStockSync] = useState(null);
  const [review, setReview] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [runningJob, setRunningJob] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [intervalDrafts, setIntervalDrafts] = useState({});

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [cron, autoStock, sync, autoReview] = await Promise.all([
        shopeeApi.getCronStatus(), shopeeApi.getAutoStockSettings(),
        shopeeApi.getStockSyncSettings(), shopeeAutoReviewApi.getStatus()
      ]);
      setStatus(cron); setStock(autoStock?.settings || null);
      setStockSync(sync?.data || null); setReview(autoReview?.setting || autoReview?.data || null);
      setIntervalDrafts({
        shopee_auto_stock: String(autoStock?.settings?.intervalMinutes || 5),
        shopee_stock_sync: String(sync?.data?.intervalMinutes || 5),
        shopee_auto_review: String(autoReview?.setting?.intervalMinutes || autoReview?.data?.intervalMinutes || 15),
        ...(cron?.jobs || []).reduce((acc, job) => { if (job.intervalMinutes) acc[job.id] = String(job.intervalMinutes); return acc; }, {}),
      });
    } catch (e) { setError(e?.message || "Không tải được trạng thái Cron."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const history = useMemo(() => {
    const map = {};
    (status?.recentRuns || []).forEach((run) => {
      if (!map[run.job]) map[run.job] = [];
      if (map[run.job].length < 20) map[run.job].push(run);
    });
    return map;
  }, [status]);

  const update = async (id, patch) => {
    setSaving(id); setError(""); setNotice("");
    try {
      if (id === "shopee_auto_stock") {
        const next = { ...stock, ...patch };
        const result = await shopeeApi.saveAutoStockSettings(next); setStock(result?.settings || next);
      } else if (id === "shopee_stock_sync") {
        const next = { ...stockSync, ...patch };
        const result = await shopeeApi.saveStockSyncSettings(next); setStockSync(result?.data || next);
      } else if (id === "shopee_auto_review") {
        if (patch.enabled !== undefined) {
          const result = patch.enabled ? await shopeeAutoReviewApi.enable() : await shopeeAutoReviewApi.disable();
          setReview(result?.data || { ...review, ...patch });
        }
        if (patch.intervalMinutes !== undefined) {
          const result = await shopeeAutoReviewApi.updateSettings({ intervalMinutes: Number(patch.intervalMinutes) });
          setReview(result?.data || { ...review, ...patch });
        }
      } else if (patch.intervalMinutes !== undefined) {
        await shopeeApi.saveCronInterval({ jobId: id, intervalMinutes: Number(patch.intervalMinutes) });
      }
      await refresh(); setNotice("Đã lưu cấu hình Cron.");
    } catch (e) { setError(e?.message || "Không thể cập nhật Cron."); }
    finally { setSaving(""); }
  };

  const runManual = async (job) => {
    setRunningJob(job.id); setError(""); setNotice("");
    try {
      let result;
      if (job.id === "shopee_order_sync") result = await shopeeApi.runOrderSyncNow();
      else if (job.id === "shopee_auto_stock") result = await shopeeApi.runAutoStockNow();
      else if (job.id === "shopee_stock_sync") result = await shopeeApi.runStockSyncNow();
      else if (job.id === "shopee_auto_review") result = await shopeeAutoReviewApi.runNow();
      else throw new Error("Cron này chưa có API chạy thủ công.");
      if (result?.success === false) throw new Error(result.message || result.error || "Cron chạy không thành công.");
      setNotice(`Đã gửi lệnh chạy thủ công: ${job.name}. ${result?.message || ""}`);
      await refresh();
    } catch (e) { setError(e?.message || "Không thể chạy Cron thủ công."); }
    finally { setRunningJob(""); }
  };
  const canRunManual = (id) => ["shopee_order_sync", "shopee_auto_stock", "shopee_stock_sync", "shopee_auto_review"].includes(id);

  const enabledOf = (job) => job.id === "shopee_auto_stock" ? stock?.enabled === true : job.id === "shopee_stock_sync" ? stockSync?.enabled === true : job.id === "shopee_auto_review" ? review?.enabled === true : job.enabled !== false;
  const intervalOf = (id) => id === "shopee_auto_stock" ? stock?.intervalMinutes || 5 : id === "shopee_stock_sync" ? stockSync?.intervalMinutes || 5 : id === "shopee_auto_review" ? review?.intervalMinutes || 15 : status?.jobs?.find((job) => job.id === id)?.intervalMinutes || 5;
  const canEdit = (id) => id !== "cron_dispatcher" && id !== "cron_dispatcher_failure" && status?.jobs?.some((job) => job.id === id && Number.isFinite(Number(job.intervalMinutes)));
  const canToggle = (id) => ["shopee_auto_stock", "shopee_stock_sync", "shopee_auto_review"].includes(id);

  return <Box sx={{ p: { xs: 1, md: 3 }, maxWidth: 1400, mx: "auto" }}>
    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2} mb={3}>
      <Box><Typography variant="h5" fontWeight={800}>Quản lý Cron</Typography><Typography color="text.secondary">Cloudflare Worker · Giờ Việt Nam (UTC+7)</Typography></Box>
      <Button variant="outlined" startIcon={<Refresh />} onClick={refresh} disabled={loading}>Làm mới</Button>
    </Stack>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
    <Grid container spacing={2} mb={2}>
      {[["Tổng Cron", status?.summary?.total ?? status?.jobs?.length ?? 0], ["Thất bại", status?.summary?.failed ?? 0], ["Có lỗi một phần", status?.summary?.partial ?? 0], ["Đang chạy", status?.summary?.running ?? 0]].map(([label, value]) => <Grid item xs={6} md={3} key={label}><Card variant="outlined"><CardContent><Typography color="text.secondary">{label}</Typography><Typography variant="h4" fontWeight={800}>{loading ? "…" : value}</Typography></CardContent></Card></Grid>)}
    </Grid>
    {loading && !status ? <Box textAlign="center" py={6}><CircularProgress /></Box> : <Stack spacing={1.5}>
      {(status?.jobs || []).map((job) => {
        const open = !!expanded[job.id], latest = job.latest, runs = history[job.id] || [], enabled = enabledOf(job), editable = canEdit(job.id);
        return <Card variant="outlined" key={job.id}><CardContent sx={{ pb: "16px !important" }}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ md: "center" }}>
            <Box flex={1} minWidth={0}>
              <Typography fontWeight={750}>{job.name}</Typography>
              <Typography variant="caption" color="text.secondary">{job.id} · {job.cron} · UTC</Typography>
              <Stack direction="row" spacing={1} mt={1} flexWrap="wrap">
                <Chip size="small" label={labels[latest?.status] || latest?.status || "Chưa có nhật ký"} color={latest?.status === "success" ? "success" : ["failed", "partial", "blocked"].includes(latest?.status) ? "error" : "default"} />
                <Chip size="small" variant="outlined" label={enabled ? "Đang bật" : "Đang tắt"} />
                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>Lần chạy gần nhất: {dateText(latest?.finishedAt || latest?.startedAt || latest?.scheduledTime)}</Typography>
              </Stack>
            </Box>
            {editable && <Stack direction="row" spacing={1} alignItems="center">
              <TextField select size="small" label="Chu kỳ" value={String(intervalDrafts[job.id] ?? intervalOf(job.id))} disabled={!!saving} onChange={(e) => setIntervalDrafts((p) => ({ ...p, [job.id]: e.target.value }))} sx={{ width: 112 }}>
                {[5, 10, 15, 30, 60, 1440, 43200].map((n) => <MenuItem key={n} value={String(n)}>{n === 1440 ? "24 giờ" : n === 43200 ? "30 ngày" : `${n} phút`}</MenuItem>)}
              </TextField>
              <Button size="small" variant="outlined" disabled={!!saving || Number(intervalDrafts[job.id] ?? intervalOf(job.id)) === Number(intervalOf(job.id))} onClick={() => update(job.id, { intervalMinutes: Number(intervalDrafts[job.id]) })}>Lưu chu kỳ</Button>
              {canToggle(job.id) && <Button size="small" variant={enabled ? "outlined" : "contained"} color={enabled ? "warning" : "success"} disabled={!!saving} onClick={() => update(job.id, { enabled: !enabled })}>{saving === job.id ? "Đang lưu" : enabled ? "Tắt" : "Bật"}</Button>}
              <Button size="small" variant="contained" color="primary" disabled={!canRunManual(job.id) || !!runningJob || !!saving} onClick={() => runManual(job)}>{runningJob === job.id ? "Đang chạy…" : "Chạy thủ công"}</Button>
            </Stack>}
            <Button size="small" endIcon={open ? <ExpandLess /> : <ExpandMore />} onClick={() => setExpanded((p) => ({ ...p, [job.id]: !p[job.id] }))}>Chi tiết</Button>
          </Stack>
          <Collapse in={open}><Box mt={2} pt={2} borderTop="1px solid" borderColor="divider"><Grid container spacing={2}>
            <Grid item xs={12} md={6}><Typography fontWeight={700} mb={1}>Lần chạy mới nhất</Typography>
              {latest ? <><Typography variant="body2">Bắt đầu: {dateText(latest.startedAt || latest.scheduledTime)}</Typography><Typography variant="body2">Kết thúc: {dateText(latest.finishedAt)}</Typography><Typography variant="body2">Thời gian: {latest.durationMs ?? "—"} ms</Typography><Typography variant="body2">Run ID: {latest._id || "—"}</Typography></> : <Typography color="text.secondary">Chưa có nhật ký.</Typography>}
            </Grid>
            <Grid item xs={12} md={6}><Typography fontWeight={700} color={latest?.error || latest?.errorMessage ? "error.main" : "text.primary"} mb={1}>Lỗi chi tiết</Typography><Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{latest?.errorMessage || latest?.error || "Không có lỗi."}</Typography>{latest?.errorDetails && <Box component="pre" sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1, whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 12 }}>{jsonText(latest.errorDetails)}</Box>}</Grid>
            <Grid item xs={12}><Typography fontWeight={700} mb={1}>Lịch sử 20 lần chạy gần nhất</Typography>{runs.length ? runs.map((run, i) => <Box key={run._id || i} sx={{ py: 1, borderTop: "1px solid", borderColor: "divider" }}><Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}><Typography variant="body2">{dateText(run.startedAt || run.scheduledTime)} → {dateText(run.finishedAt)} · {run.durationMs ?? "—"} ms</Typography><Chip size="small" label={labels[run.status] || run.status} color={run.status === "success" ? "success" : ["failed", "partial", "blocked"].includes(run.status) ? "error" : "default"} /></Stack>{(run.errorMessage || run.error) && <Typography color="error.main" variant="body2">{run.errorMessage || run.error}</Typography>}{run.errorDetails && <Box component="pre" sx={{ fontSize: 11, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{jsonText(run.errorDetails)}</Box>}</Box>) : <Typography color="text.secondary" variant="body2">Chưa có lịch sử cho tác vụ này.</Typography>}</Grid>
            {latest?.result && <Grid item xs={12}><Typography fontWeight={700} mb={1}>Kết quả thực thi</Typography><Box component="pre" sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 1, whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 320, overflow: "auto", fontSize: 12 }}>{jsonText(latest.result)}</Box></Grid>}
          </Grid></Box></Collapse>
        </CardContent></Card>;
      })}
    </Stack>}
  </Box>;
}
