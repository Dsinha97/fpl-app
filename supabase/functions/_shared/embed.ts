// Text embeddings with Supabase's built-in model, run inside the Edge runtime.
// No external key: this is why the chat's own LLM key is never used for
// retrieval. gte-small returns 384 dimensions; with normalize on, cosine
// distance in pgvector (`<=>`) is the right comparison.

// The Supabase.ai global is provided by the Edge runtime and has no type package.
declare const Supabase: {
  ai: {
    Session: new (model: string) => {
      run(input: string, opts: { mean_pool: boolean; normalize: boolean }): Promise<number[]>;
    };
  };
};

export const EMBEDDING_MODEL = "gte-small";
export const EMBEDDING_DIMENSIONS = 384;

let session: InstanceType<typeof Supabase.ai.Session> | null = null;

export async function embedText(text: string): Promise<number[]> {
  session ??= new Supabase.ai.Session(EMBEDDING_MODEL);
  const vector = await session.run(text, { mean_pool: true, normalize: true });
  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`embedding has ${vector.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`);
  }
  return vector;
}

/** pgvector's text input form, which supabase-js passes through as a string. */
export const toVectorLiteral = (v: number[]) => `[${v.join(",")}]`;
