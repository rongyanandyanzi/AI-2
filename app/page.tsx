"use client";

import { ChangeEvent, FormEvent, useMemo, useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
  image?: {
    dataUrl: string;
    name: string;
  };
};

type Intake = {
  age: string;
  sex: string;
  duration: string;
  symptoms: string;
  history: string;
  medicine: string;
};

const quickPrompts = [
  "我头痛两天了，伴随轻微恶心，应该注意什么？",
  "咳嗽一周，夜间更明显，需要去医院吗？",
  "体检发现血压偏高，日常怎么调整？"
];

const maxImageSize = 4 * 1024 * 1024;

export default function Home() {
  const intake: Intake = {
    age: "",
    sex: "",
    duration: "",
    symptoms: "",
    history: "",
    medicine: ""
  };
  const [question, setQuestion] = useState("");
  const [image, setImage] = useState<Message["image"]>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canAsk = useMemo(
    () => question.trim().length > 0 || Boolean(image),
    [image, question]
  );

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件。");
      return;
    }

    if (file.size > maxImageSize) {
      setError("图片不能超过 4MB，请压缩后再上传。");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImage({ dataUrl: reader.result, name: file.name });
      }
    };
    reader.onerror = () => setError("图片读取失败，请重新选择。");
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAsk || loading) return;

    const userText = question.trim() || "请看这张图片，结合问诊信息给我健康建议。";
    const nextMessages: Message[] = [...messages, { role: "user", content: userText, image }];

    setMessages(nextMessages);
    setQuestion("");
    setImage(undefined);
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/consult", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intake, messages: nextMessages })
      });

      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error || "请求失败，请稍后再试。");
      }

      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.answer || "暂时没有生成回答。" }
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "请求失败，请稍后再试。");
      setMessages(messages);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="appShell">
      <section className="heroBand" aria-label="AI 健康问诊">
        <div className="heroCopy">
          <p className="eyebrow">AI Health Consult</p>
          <h1>安心问诊 AI</h1>
          <p>
            直接描述你的不舒服，也可以上传图片，AI 会帮你梳理风险、下一步处理和就医时机。
          </p>
        </div>
        <div className="heroPanel" aria-label="安全提醒">
          <strong>紧急情况请立即就医</strong>
          <span>胸痛、呼吸困难、意识异常、大出血、严重过敏、卒中样症状等不要等待 AI 回复。</span>
        </div>
      </section>

      <section className="workspace simpleWorkspace">
        <section className="chatPanel" aria-label="问诊对话">
          <div className="chatTopbar">
            <div>
              <h2>问医生助手</h2>
              <p>直接提问即可。回答仅供健康科普和就医决策参考，不能替代医生诊断。</p>
            </div>
            <span className="statusPill">{loading ? "分析中" : "在线"}</span>
          </div>

          <div className="quickRow" aria-label="快捷提问">
            {quickPrompts.map((prompt) => (
              <button type="button" key={prompt} onClick={() => setQuestion(prompt)}>
                {prompt}
              </button>
            ))}
          </div>

          <div className="messages" aria-live="polite">
            {messages.length === 0 ? (
              <div className="emptyState">
                <span className="pulse" />
                <h3>直接说你哪里不舒服</h3>
                <p>例如“嗓子疼两天，有点发烧”，也可以上传皮肤、伤口或检查单图片。</p>
              </div>
            ) : (
              messages.map((message, index) => (
                <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
                  <span>{message.role === "user" ? "我" : "AI"}</span>
                  <div className="messageBody">
                    {message.image && (
                      <img
                        className="messageImage"
                        src={message.image.dataUrl}
                        alt={message.image.name || "上传的问诊图片"}
                      />
                    )}
                    <p>{message.content}</p>
                  </div>
                </article>
              ))
            )}
            {loading && (
              <article className="message assistant">
                <span>AI</span>
                <div className="messageBody">
                  <p>正在结合你的问诊信息梳理建议...</p>
                </div>
              </article>
            )}
          </div>

          {error && <div className="errorBox">{error}</div>}

          <form className="composer" onSubmit={handleSubmit}>
            {image && (
              <div className="imagePreview">
                <img src={image.dataUrl} alt={image.name || "待发送图片"} />
                <div>
                  <strong>{image.name}</strong>
                  <button type="button" onClick={() => setImage(undefined)}>
                    移除
                  </button>
                </div>
              </div>
            )}
            <div className="composerRow">
              <label className="imageUploadButton">
                图片
                <input accept="image/*" type="file" onChange={handleImageChange} />
              </label>
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="输入你的健康问题，例如：头痛两天，有点恶心，需要马上去医院吗？"
                rows={1}
              />
              <button type="submit" disabled={!canAsk || loading}>
                {loading ? "发送中" : "发送"}
              </button>
            </div>
          </form>
        </section>
      </section>
    </main>
  );
}
