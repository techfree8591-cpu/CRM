'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Bot,
  Cpu,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAiAssistant } from '@/hooks/use-ai-assistant';
import { useAssistantStore } from '@/stores/assistant-store';
import type { AiEngineAnswer } from '@/lib/ai/types';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  question?: string;
  answer?: AiEngineAnswer;
  error?: string;
}

const QUICK_QUESTIONS = [
  'How much did I earn this month?',
  'Which clients owe me money?',
  'What projects are behind schedule?',
  'How many hours did I track this week?',
  'What tasks are overdue?',
  'Which invoices are overdue?',
  'What should I work on today?',
  'Give me a business overview',
];

function severityVariant(severity: 'critical' | 'warning' | 'info'): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical') return 'destructive';
  if (severity === 'warning') return 'secondary';
  return 'outline';
}

function AnswerItems({ items }: { items: AiEngineAnswer['items'] | undefined }) {
  if (!items || items.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="rounded-lg border bg-background/50 px-3 py-2 text-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{item.title}</p>
            <Badge variant={severityVariant(item.severity)} className="shrink-0 capitalize">
              {item.severity}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.reason}</p>
          {item.action && (
            <p className="mt-1 text-xs text-primary">→ {item.action}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Sources({ sources }: { sources: string[] | undefined }) {
  if (!sources || sources.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
        Based on
      </span>
      {sources.map((s) => (
        <Badge key={s} variant="outline" className="px-1.5 py-0 text-[11px] normal-case">
          {s.replace(/_/g, ' ')}
        </Badge>
      ))}
    </div>
  );
}

let messageCounter = 0;
const nextId = () => `msg-${++messageCounter}-${Date.now()}`;

export function AssistantPanel() {
  const { open, closeAssistant, contextLabel, seed } = useAssistantStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [activeSeedNonce, setActiveSeedNonce] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const ask = useAiAssistant();

  // React-sanctioned "adjusting state during render": when a contextual seed
  // arrives (e.g. from project insights), start a fresh exchange exactly once.
  if (open && seed && activeSeedNonce !== seed.nonce) {
    setActiveSeedNonce(seed.nonce);
    setMessages([]);
  }
  if (!open && activeSeedNonce !== null) {
    setActiveSeedNonce(null);
  }

  // Fire the seeded question only when the panel opens with a fresh seed.
  // No synchronous setState here: answers are appended from the async callbacks.
  useEffect(() => {
    if (!open || !seed || activeSeedNonce !== seed.nonce) return;
    ask.mutate(seed.question, {
      onSuccess: (answer) =>
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', answer },
        ]),
      onError: (err) =>
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', error: err.message },
        ]),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seed, activeSeedNonce]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, ask.isPending]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || ask.isPending) return;
    setInput('');
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', question: q }]);
    ask.mutate(q, {
      onSuccess: (answer) =>
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', answer },
        ]),
      onError: (err) =>
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', error: err.message },
        ]),
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const seedVisible = open && seed && activeSeedNonce === seed.nonce;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && closeAssistant()}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <SheetTitle className="flex items-center gap-2">
                Business Assistant
                <Badge variant="outline" className="hidden gap-1 px-1.5 py-0 text-[10px] sm:inline-flex">
                  {ask.data?.mode === 'llm' ? (
                    <>
                      <Wand2 className="h-2.5 w-2.5" /> AI
                    </>
                  ) : (
                    <>
                      <Cpu className="h-2.5 w-2.5" /> Data
                    </>
                  )}
                </Badge>
              </SheetTitle>
              <SheetDescription>
                Answers from your CRM data — no invented numbers.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {contextLabel && (
          <div className="mx-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Context: {contextLabel}
          </div>
        )}

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-4 px-4 pb-4">
            {messages.length === 0 && !seedVisible && (
              <div className="rounded-xl border bg-card p-4 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  <Bot className="h-4 w-4 text-primary" />
                  Hi — I&apos;m your CRM assistant.
                </div>
                <p className="mt-2 text-muted-foreground">
                  Ask me about your earnings, overdue invoices, tasks, project
                  deadlines, tracked time, or saved knowledge articles.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => send(q)}
                      className="rounded-full border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {seedVisible && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                  {seed.question}
                </div>
              </div>
            )}

            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                    {m.question}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex justify-start">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <Bot className="h-3.5 w-3.5 text-primary" />
                      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        {m.answer?.mode === 'llm' ? 'AI' : 'Assistant'}
                      </span>
                    </div>
                    {m.error ? (
                      <div className="mt-1.5 flex items-start gap-2 text-sm text-destructive">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{m.error}</span>
                      </div>
                    ) : (
                      <>
                        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">
                          {m.answer?.answer}
                        </p>
                        <AnswerItems items={m.answer?.items} />
                        <Sources sources={m.answer?.sources} />
                        {m.answer?.disclaimer && (
                          <p className="mt-2 text-[11px] italic text-muted-foreground">
                            {m.answer.disclaimer}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )
            )}

            {ask.isPending && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2.5 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <div className="border-t p-3">
          <div className="flex items-center gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your business…"
              className="flex-1"
              disabled={ask.isPending}
              maxLength={400}
            />
            <Button
              size="icon"
              onClick={() => send(input)}
              disabled={ask.isPending || !input.trim()}
              aria-label="Send question"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Your data stays in your CRM. An AI provider is only used when
            configured server-side.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
