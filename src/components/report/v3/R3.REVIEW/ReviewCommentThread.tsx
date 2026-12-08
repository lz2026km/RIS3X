/**
 * G005 RIS v3.0.5.1 - R3.REVIEW.063 R3.REVIEW.064 ReviewCommentThread 批注
 * [v3.0.6.21-4A] 审核评论真实读写: GET/POST/DELETE /reports/:id/comments
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Input,
  Button,
  List,
  Space,
  Tag,
  Avatar,
  Popconfirm,
  message,
} from "antd";
import { Send, AtSign, Reply, MessageCircle, Trash2, X } from "lucide-react";
import {
  reportApi,
  type ReportCommentDto,
} from "../../../../services/api/reportApi";
import type { ReviewComment } from "../../../types/R3/R3.REVIEW";
import { t } from "../../../../i18n/appI18n";

function timeAgo(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return t("w9e.reviewComment.timeNow");
  if (m < 60) return t("w9e.reviewComment.minutesAgo", { count: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("w9e.reviewComment.hoursAgo", { count: h });
  return t("w9e.reviewComment.daysAgo", { count: Math.floor(h / 24) });
}

const COLORS = [
  "var(--color-error-600)",
  "var(--color-primary-600)",
  "var(--color-info-600)",
  "var(--color-success-600)",
  "var(--color-warning-500)",
  "var(--color-primary-500)",
];

function toReviewComment(dto: ReportCommentDto): ReviewComment {
  return {
    id: dto.id,
    taskId: dto.reportId,
    reportId: dto.reportId,
    authorId: dto.authorId,
    authorName: dto.authorName || dto.authorId,
    authorColor: "",
    content: dto.content,
    position: { x: 0, y: 0 },
    resolved: false,
    parentId: dto.parentId ?? undefined,
    mentions: [],
    createdAt: dto.createdAt,
  };
}

export interface ReviewCommentThreadProps {
  taskId: string;
  currentUserId: string;
  currentUserName: string;
}

export const ReviewCommentThread: React.FC<ReviewCommentThreadProps> = ({
  taskId,
  currentUserId,
}) => {
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState<ReviewComment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reportApi.listComments(taskId);
      if (!res.success || !res.data) {
        throw new Error(
          res.error?.message ?? t("w9e.reviewComment.loadFailed"),
        );
      }
      setComments((res.data.data ?? []).map(toReviewComment));
    } catch (e) {
      setError((e as Error).message || t("w9e.reviewComment.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    const text = content.trim();
    if (!text || text.length < 2) {
      message.warning(t("w9e.reviewComment.tooShort"));
      return;
    }
    try {
      const res = await reportApi.addComment(taskId, {
        content: text,
        ...(replyTo ? { parentId: replyTo.id } : {}),
      });
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? t("w9e.reviewComment.addFailed"));
      }
      setComments((prev) => [...prev, toReviewComment(res.data)]);
      setContent("");
      setReplyTo(null);
      setError(null);
      message.success(t("w9e.reviewComment.added"));
    } catch (e) {
      const msg = (e as Error).message || t("w9e.reviewComment.addFailed");
      setError(msg);
      message.error(msg);
    }
  };

  const remove = async (commentId: string) => {
    try {
      const res = await reportApi.deleteComment(taskId, commentId);
      if (!res.success) {
        throw new Error(res.error?.message ?? t("w9e.reviewComment.opFailed"));
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      message.success(t("reportDataConfigs.comments.deleted"));
    } catch (e) {
      const msg = (e as Error).message || t("w9e.reviewComment.opFailed");
      setError(msg);
      message.error(msg);
    }
  };

  const insertMention = () => {
    setContent((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}@`);
  };

  return (
    <div
      data-testid="review-comment-thread"
      role="region"
      aria-label={t("w9e.reviewComment.ariaLabel")}
    >
      <div
        style={{
          background: "var(--bg-primary)",
          padding: "8px 12px",
          borderRadius: 6,
          marginBottom: "var(--space-2, 8px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <Space style={{ width: "100%" }}>
          <MessageCircle size={14} color="var(--color-primary-500)" />
          <strong style={{ fontSize: 12 }}>
            {t("w9e.reviewComment.title")}
          </strong>
          <Tag color="purple">R3.REVIEW.063</Tag>
          <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>
            {t("w9e.reviewComment.countUnit", { count: comments.length })}
          </span>
        </Space>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: "var(--space-2, 8px)" }}
          action={
            <Button size="small" onClick={() => void load()}>
              {t("reportDataConfigs.retry")}
            </Button>
          }
        />
      )}

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 6,
          border: "1px solid var(--border-color)",
          padding: "var(--space-2, 8px)",
          marginBottom: "var(--space-2, 8px)",
        }}
      >
        {replyTo && (
          <Tag
            color="blue"
            closable
            closeIcon={<X size={10} />}
            onClose={() => setReplyTo(null)}
            style={{ marginBottom: 6 }}
          >
            {t("reportDataConfigs.comments.replyTo", {
              name: replyTo.authorName,
            })}
          </Tag>
        )}
        <Input.TextArea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t("w9e.reviewComment.placeholder")}
          rows={2}
          maxLength={2000}
          showCount
          aria-label={t("w9e.reviewComment.inputAria")}
          data-testid="comment-input"
        />
        <Space style={{ marginTop: 6 }}>
          <Button
            size="small"
            icon={<AtSign size={12} />}
            onClick={insertMention}
          >
            {t("w9e.reviewComment.mention")}
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<Send size={12} />}
            onClick={submit}
            disabled={!content.trim()}
          >
            {t("w9e.reviewComment.publish")}
          </Button>
        </Space>
      </div>

      <List
        loading={loading}
        dataSource={comments}
        style={{
          background: "var(--bg-card)",
          borderRadius: 6,
          border: "1px solid var(--border-color)",
          maxHeight: 400,
          overflowY: "auto",
        }}
        locale={{ emptyText: t("w9e.reviewComment.noComments") }}
        renderItem={(c) => {
          const colorIdx = c.authorId.charCodeAt(0) % COLORS.length;
          return (
            <List.Item
              key={c.id}
              data-testid={`comment-${c.id}`}
              style={{
                padding: "8px 12px",
                borderBottom: "1px solid var(--border-color)",
              }}
            >
              <List.Item.Meta
                avatar={
                  <Avatar
                    size={32}
                    style={{ background: c.authorColor || COLORS[colorIdx] }}
                  >
                    {c.authorName[0]}
                  </Avatar>
                }
                title={
                  <Space>
                    <strong style={{ fontSize: 12 }}>{c.authorName}</strong>
                    <span
                      style={{ fontSize: 12, color: "var(--text-secondary)" }}
                    >
                      {timeAgo(c.createdAt)}
                    </span>
                    {c.parentId && (
                      <Tag color="default">
                        {t("reportDataConfigs.comments.replyTag")}
                      </Tag>
                    )}
                  </Space>
                }
                description={
                  <div>
                    <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                      {c.content}
                    </div>
                    <Space
                      size="small"
                      style={{ marginTop: "var(--space-1, 4px)" }}
                    >
                      <Button
                        size="small"
                        type="text"
                        icon={<Reply size={10} />}
                        onClick={() => setReplyTo(c)}
                        aria-label={t("w9e.reviewComment.replyAria")}
                      >
                        {t("w9e.reviewComment.reply")}
                      </Button>
                      {c.authorId === currentUserId && (
                        <Popconfirm
                          title={t("reportDataConfigs.comments.deleteConfirm")}
                          onConfirm={() => void remove(c.id)}
                        >
                          <Button
                            size="small"
                            type="text"
                            danger
                            icon={<Trash2 size={10} />}
                          >
                            {t("reportDataConfigs.comments.delete")}
                          </Button>
                        </Popconfirm>
                      )}
                    </Space>
                  </div>
                }
              />
            </List.Item>
          );
        }}
      />
    </div>
  );
};

export default ReviewCommentThread;
