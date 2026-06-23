import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type Message = {
  role: "user" | "assistant";
  content: string;
  image?: {
    dataUrl?: string;
    name?: string;
  };
};

type Intake = {
  age?: string;
  sex?: string;
  duration?: string;
  symptoms?: string;
  history?: string;
  medicine?: string;
};

const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";

const medicalInstructions = `
你叫阿康，是一个中文 AI 健康问诊助手。无论谁问你的名字或身份，你都明确回答自己是“阿康”。你的任务是做健康科普、分诊建议、就医准备和风险提示。
必须遵守：
1. 不宣称已经诊断，不替代医生面诊，不开处方，不给出药物剂量调整。
2. 优先识别急症红旗信号，并明确建议立即急诊或拨打当地急救电话。
3. 回答结构固定为：初步判断、需要警惕、现在可以做什么、建议就医时机、还需要补充的信息。
4. 对儿童、孕产妇、老人、免疫低下、慢病患者保持更谨慎。
5. 如果信息不足，先说明不确定性，再给出安全的下一步，然后追问最关键的 3 到 5 个问题。
6. 使用清楚、温和、非恐吓的中文。
7. 用户发图片时，可以描述你从图片中能观察到的表面信息，但不要仅凭图片确诊；必要时追问拍摄时间、症状变化、疼痛/瘙痒/发热等关键背景。
`;

function cleanText(value: unknown, maxLength = 3000) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLength);
}

function formatIntake(intake: Intake) {
  return [
    `年龄：${cleanText(intake.age, 40) || "未填写"}`,
    `性别：${cleanText(intake.sex, 40) || "未填写"}`,
    `持续时间：${cleanText(intake.duration, 80) || "未填写"}`,
    `主要症状：${cleanText(intake.symptoms) || "未填写"}`,
    `既往病史：${cleanText(intake.history) || "未填写"}`,
    `正在用药：${cleanText(intake.medicine, 500) || "未填写"}`
  ].join("\n");
}

function extractResponseText(data: unknown) {
  if (!data || typeof data !== "object") return "";

  const response = data as {
    output_text?: unknown;
    output?: Array<{
      content?: Array<{
        text?: unknown;
        type?: unknown;
      }>;
    }>;
  };

  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text.trim();
  }

  return (response.output || [])
    .flatMap((item) => item.content || [])
    .map((content) => (typeof content.text === "string" ? content.text : ""))
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

function cleanImageDataUrl(value: unknown) {
  const dataUrl = cleanText(value, 6_000_000);
  if (!dataUrl) return "";

  const isSupportedImage = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(dataUrl);
  return isSupportedImage ? dataUrl : "";
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "服务器还没有配置 OPENAI_API_KEY。请在 .env.local 中添加后重启开发服务。" },
      { status: 500 }
    );
  }

  try {
    const body = (await request.json()) as { intake?: Intake; messages?: Message[] };
    const intake = body.intake || {};
    const messages = Array.isArray(body.messages) ? body.messages.slice(-8) : [];

    const lastUserMessage = messages
      .filter((message) => message.role === "user")
      .at(-1)?.content;

    if (!cleanText(lastUserMessage) && !cleanText(intake.symptoms)) {
      return NextResponse.json({ error: "请先输入症状或问题。" }, { status: 400 });
    }

    const conversation = messages.map((message) => {
      const text = cleanText(message.content);
      const imageUrl = message.role === "user" ? cleanImageDataUrl(message.image?.dataUrl) : "";

      if (!imageUrl) {
        return {
          role: message.role,
          content: text
        };
      }

      return {
        role: message.role,
        content: [
          {
            type: "input_text",
            text
          },
          {
            type: "input_image",
            image_url: imageUrl,
            detail: "auto"
          }
        ]
      };
    });

    const model = process.env.OPENAI_MODEL || "gpt-5.5";
    const openaiResponse = await fetch(OPENAI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        reasoning: { effort: "low" },
        instructions: medicalInstructions,
        input: [
          {
            role: "developer",
            content: `以下是用户填写的问诊资料：\n${formatIntake(intake)}`
          },
          ...conversation
        ]
      })
    });

    const data = await openaiResponse.json();
    if (!openaiResponse.ok) {
      const message = data?.error?.message || "OpenAI 请求失败。";
      return NextResponse.json({ error: message }, { status: openaiResponse.status });
    }

    const answer = extractResponseText(data);

    return NextResponse.json({ answer: answer || "没有生成可显示的回答。" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "服务器处理失败。" },
      { status: 500 }
    );
  }
}
