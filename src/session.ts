export interface Variant {
  id: string;
  label: string;
  description: string;
  html: string;
}

export interface SelectionResult {
  variantId: string;
  variantLabel: string;
  variantDescription: string;
  variantHtml: string;
  feedback: string;
  disliked: string[];
}

export interface Session {
  id: string;
  description: string;
  variants: Variant[];
  result: SelectionResult | null;
  resolved: boolean;
}

const sessions = new Map<string, Session>();
const resolvers = new Map<string, (value: Session) => void>();

export function createSession(
  description: string,
  variants: Variant[]
): Session {
  const id = `dp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const session: Session = {
    id,
    description,
    variants,
    result: null,
    resolved: false,
  };
  sessions.set(id, session);
  return session;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

export function selectVariant(
  sessionId: string,
  variantId: string,
  feedback: string,
  disliked: string[] = []
): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;

  if (variantId === "__none__") {
    session.result = {
      variantId: "__none__",
      variantLabel: "None",
      variantDescription: "User rejected all variants",
      variantHtml: "",
      feedback,
      disliked,
    };
  } else {
    const variant = session.variants.find((v) => v.id === variantId);
    if (!variant) return false;

    session.result = {
      variantId: variant.id,
      variantLabel: variant.label,
      variantDescription: variant.description,
      variantHtml: variant.html,
      feedback,
      disliked,
    };
  }

  session.resolved = true;

  const resolver = resolvers.get(sessionId);
  if (resolver) {
    resolver(session);
    resolvers.delete(sessionId);
  }
  return true;
}

export function waitForSelection(sessionId: string): Promise<Session> {
  const session = sessions.get(sessionId);
  if (session?.resolved) return Promise.resolve(session);

  return new Promise((resolve) => {
    resolvers.set(sessionId, resolve);
  });
}

export function deleteSession(id: string): void {
  sessions.delete(id);
  resolvers.delete(id);
}
