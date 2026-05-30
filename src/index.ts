import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-openalex-topics";
const VERSION = "0.1.0";
const SUBJECT_KIND = "openalex.topic";
const DEFAULT_API_URL = "https://api.openalex.org";
const DEFAULT_SEARCH = "Artificial Intelligence in Medicine";

interface Config {
  apiUrl: string;
  search: string;
  filter?: string;
  sort?: string;
  mailto?: string;
  localQuery?: string;
  limit: number;
}

interface OpenAlexTopicNode {
  id?: string;
  display_name?: string;
}

interface OpenAlexTopic {
  id?: string;
  display_name?: string;
  description?: string;
  keywords?: string[];
  domain?: OpenAlexTopicNode;
  field?: OpenAlexTopicNode;
  subfield?: OpenAlexTopicNode;
  siblings?: OpenAlexTopicNode[];
  works_count?: number;
  cited_by_count?: number;
  updated_date?: string;
  created_date?: string;
}

interface OpenAlexListResponse {
  meta?: { count?: number; per_page?: number; page?: number; next_cursor?: string };
  results?: OpenAlexTopic[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("OPENALEX_API_URL"), DEFAULT_API_URL),
    search: optionalEnv("OPENALEX_TOPIC_SEARCH") ?? optionalEnv("OPENALEX_SEARCH") ?? DEFAULT_SEARCH,
    filter: optionalEnv("OPENALEX_TOPIC_FILTER") ?? optionalEnv("OPENALEX_FILTER"),
    sort: optionalEnv("OPENALEX_TOPIC_SORT") ?? optionalEnv("OPENALEX_SORT"),
    mailto: optionalEnv("OPENALEX_MAILTO"),
    localQuery: optionalEnv("OPENALEX_TOPIC_LOCAL_QUERY") ?? optionalEnv("OPENALEX_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("OPENALEX_TOPIC_LIMIT") ?? optionalEnv("OPENALEX_LIMIT"), 25, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function topicId(topic: OpenAlexTopic): string {
  return topic.id ?? "";
}

function shortTopicId(id: string): string {
  return id.replace(/^https?:\/\/openalex\.org\//, "");
}

function topicSubjectId(id: string): string {
  return `${SUBJECT_KIND}:${encodePart(id)}`;
}

function parseTopicSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!value) throw new Error(`expected id '${SUBJECT_KIND}:<openalex-topic-id>', got '${id}'`);
  return value;
}

function toIso(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value) ? `${value}Z` : value;
  const millis = Date.parse(normalized);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : undefined;
}

function titleFromTopic(topic: OpenAlexTopic): string {
  return topic.display_name || shortTopicId(topicId(topic));
}

function nativeStatus(topic: OpenAlexTopic): string {
  return topic.subfield?.display_name ? normalizeLabelValue(topic.subfield.display_name) : "topic";
}

function statusFromTopic(topic: OpenAlexTopic): SubjectStatus {
  return topicId(topic) && titleFromTopic(topic) ? "done" : "ready";
}

function priorityFromTopic(topic: OpenAlexTopic): number {
  const cited = topic.cited_by_count ?? 0;
  if (cited >= 500000) return 1;
  if (cited >= 100000) return 2;
  if ((topic.works_count ?? 0) > 0) return 3;
  return 4;
}

function labelsFromTopic(config: Config, topic: OpenAlexTopic): string[] {
  const labels = new Set<string>(["openalex", "topic", nativeStatus(topic)]);
  if (config.search) labels.add(`search:${normalizeLabelValue(config.search)}`);
  if (topic.domain?.display_name) labels.add(`domain:${normalizeLabelValue(topic.domain.display_name)}`);
  if (topic.field?.display_name) labels.add(`field:${normalizeLabelValue(topic.field.display_name)}`);
  if (topic.subfield?.display_name) labels.add(`subfield:${normalizeLabelValue(topic.subfield.display_name)}`);
  for (const keyword of topic.keywords?.slice(0, 4) ?? []) labels.add(`keyword:${normalizeLabelValue(keyword)}`);
  return [...labels];
}

function descriptionFromTopic(topic: OpenAlexTopic): string {
  const hierarchy = [topic.domain?.display_name, topic.field?.display_name, topic.subfield?.display_name].filter(Boolean).join(" > ");
  const stats = [`works:${topic.works_count ?? 0}`, `citations:${topic.cited_by_count ?? 0}`];
  return [hierarchy, topic.description, ...stats].filter(Boolean).join(" | ");
}

function subjectFromTopic(config: Config, topic: OpenAlexTopic, fetchedAt = new Date().toISOString()): Subject {
  const id = topicId(topic);
  return {
    id: topicSubjectId(id),
    kind: SUBJECT_KIND,
    title: titleFromTopic(topic),
    description: descriptionFromTopic(topic),
    status: statusFromTopic(topic),
    created_at: toIso(topic.created_date) ?? fetchedAt,
    updated_at: toIso(topic.updated_date) ?? fetchedAt,
    labels: labelsFromTopic(config, topic),
    assignee: topic.subfield?.display_name || topic.field?.display_name || topic.domain?.display_name,
    url: id || undefined,
    native_status: nativeStatus(topic),
    priority: priorityFromTopic(topic),
    custom: {
      openalex_id: id,
      short_id: shortTopicId(id),
      description: topic.description,
      keywords: topic.keywords,
      domain: topic.domain,
      field: topic.field,
      subfield: topic.subfield,
      siblings: topic.siblings,
      works_count: topic.works_count,
      cited_by_count: topic.cited_by_count,
      raw: topic,
    },
  };
}

function matchesConfiguredFilters(config: Config, topic: OpenAlexTopic): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    topic.id,
    topic.display_name,
    topic.description,
    topic.keywords?.join(" "),
    topic.domain?.id,
    topic.domain?.display_name,
    topic.field?.id,
    topic.field?.display_name,
    topic.subfield?.id,
    topic.subfield?.display_name,
    topic.siblings?.map((sibling) => [sibling.id, sibling.display_name].filter(Boolean).join(" ")).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, topic: OpenAlexTopic, params: SubjectListParams): boolean {
  if (!topicId(topic) || !matchesConfiguredFilters(config, topic)) return false;
  const subject = subjectFromTopic(config, topic);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

class OpenAlexTopicsClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    if (this.config.mailto) url.searchParams.set("mailto", this.config.mailto);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`OpenAlex API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(limit = this.config.limit): Promise<OpenAlexTopic[]> {
    const payload = await this.requestJson<OpenAlexListResponse>("/topics", {
      search: this.config.search,
      filter: this.config.filter,
      sort: this.config.sort,
      per_page: limit,
    });
    return payload.results ?? [];
  }

  async get(id: string): Promise<OpenAlexTopic> {
    return this.requestJson<OpenAlexTopic>(`/topics/${encodePart(shortTopicId(id))}`);
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: OpenAlexTopicsClient; config: Config } | null = null;
  const runtime = (): { client: OpenAlexTopicsClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new OpenAlexTopicsClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list(listLimit(params, config.limit));
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromTopic(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromTopic(config, await client.get(parseTopicSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["topic", "health-informatics", "medicine", "computer-science", "artificial-intelligence"],
        status_dispatch_hints: [{ native_status: "health-informatics", status: "done" }],
        custom_fields: ["openalex_id", "short_id", "description", "keywords", "domain", "field", "subfield", "siblings", "works_count", "cited_by_count", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list(1);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  OpenAlexTopicsClient,
  descriptionFromTopic,
  labelsFromTopic,
  listLimit,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseTopicSubjectId,
  priorityFromTopic,
  shortTopicId,
  statusFromTopic,
  subjectFromTopic,
  titleFromTopic,
  toIso,
  topicId,
  topicSubjectId,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "OpenAlex topics subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "OPENALEX_TOPIC_SEARCH", description: `Optional OpenAlex topic search query. Defaults to ${DEFAULT_SEARCH}.`, required: false },
    { name: "OPENALEX_API_URL", description: `Optional OpenAlex API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "OPENALEX_TOPIC_FILTER", description: "Optional OpenAlex topics filter expression.", required: false },
    { name: "OPENALEX_TOPIC_SORT", description: "Optional OpenAlex topics sort expression.", required: false },
    { name: "OPENALEX_TOPIC_LOCAL_QUERY", description: "Optional local text query applied to topics after fetch.", required: false },
    { name: "OPENALEX_TOPIC_LIMIT", description: "Optional maximum topic count from 1 to 100. Defaults to 25.", required: false },
    { name: "OPENALEX_MAILTO", description: "Optional contact email sent to OpenAlex polite pool.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
