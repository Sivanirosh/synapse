import { useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { useInterfaceText } from "../app/locale";
import { Icon } from "./Icon";
import { toLearnerFacingText } from "./InlineMessageText";

type CodeProps = ComponentPropsWithoutRef<"code"> & {
  readonly node?: unknown;
};

const markdownComponents: Components = {
  a({ children, href, ...props }) {
    return (
      <a href={href} target="_blank" rel="noreferrer" {...props}>
        {children}
      </a>
    );
  },
  pre({ children }) {
    return <>{children}</>;
  },
  code({ children, className, node: _node, ...props }: CodeProps) {
    const code = childrenToText(children);
    const language = extractLanguage(className);

    if (language || className?.includes("hljs")) {
      return (
        <CodeBlock language={language ?? "text"} code={code}>
          <code className={className} {...props}>
            {children}
          </code>
        </CodeBlock>
      );
    }

    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  table({ children }) {
    return (
      <div className="chat-markdown-table-wrap">
        <table>{children}</table>
      </div>
    );
  }
};

export function ChatMarkdown({ text }: { readonly text: string }) {
  return (
    <div className="chat-markdown" dir="auto">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={markdownComponents}
      >
        {toLearnerFacingText(text)}
      </ReactMarkdown>
    </div>
  );
}

function CodeBlock({
  language,
  code,
  children
}: {
  readonly language: string;
  readonly code: string;
  readonly children: ReactNode;
}) {
  const text = useInterfaceText();
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    const ok = await copyText(code);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <figure className="chat-code-block">
      <figcaption>
        <span>{language}</span>
        <button type="button" className="icon-button" onClick={() => void copyCode()} aria-label={text.message("chat.copyCode")}>
          <Icon name={copied ? "check" : "copy"} size={15} />
        </button>
      </figcaption>
      <pre>{children}</pre>
    </figure>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function extractLanguage(className: string | undefined): string | undefined {
  const match = className?.match(/language-([a-z0-9_+-]+)/i);
  return match?.[1];
}

function childrenToText(children: ReactNode): string {
  if (children == null || typeof children === "boolean") return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(childrenToText).join("");
  if (typeof children === "object" && "props" in children) {
    const props = children.props as { readonly children?: ReactNode };
    return childrenToText(props.children);
  }
  return "";
}
