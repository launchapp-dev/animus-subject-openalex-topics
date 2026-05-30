import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://api.openalex.org",
  search: "Artificial Intelligence in Medicine",
  limit: 25,
};

const topic = {
  id: "https://openalex.org/T11636",
  display_name: "Artificial Intelligence in Healthcare and Education",
  description: "This cluster of papers explores the intersection of artificial intelligence and medicine.",
  keywords: ["Artificial Intelligence", "Machine Learning", "Healthcare", "Medical Imaging", "Clinical Decision Support"],
  domain: { id: "https://openalex.org/domains/4", display_name: "Health Sciences" },
  field: { id: "https://openalex.org/fields/27", display_name: "Medicine" },
  subfield: { id: "https://openalex.org/subfields/2718", display_name: "Health Informatics" },
  siblings: [{ id: "https://openalex.org/T14512", display_name: "Technology and Human Factors in Education and Health" }],
  works_count: 131491,
  cited_by_count: 878875,
  created_date: "2024-01-23T15:27:11",
  updated_date: "2026-05-30T03:03:40Z",
};

describe("OpenAlex topic helpers", () => {
  it("builds ids", () => {
    expect(topicId(topic)).toBe("https://openalex.org/T11636");
    expect(shortTopicId(topic.id)).toBe("T11636");
    expect(topicSubjectId(topic.id)).toBe("openalex.topic:https%3A%2F%2Fopenalex.org%2FT11636");
    expect(parseTopicSubjectId("openalex.topic:https%3A%2F%2Fopenalex.org%2FT11636")).toBe(topic.id);
    expect(parseTopicSubjectId("T11636")).toBe("T11636");
  });

  it("maps topics to subjects", () => {
    const subject = subjectFromTopic(config, topic, "2026-05-30T08:00:00Z");
    expect(subject.id).toBe("openalex.topic:https%3A%2F%2Fopenalex.org%2FT11636");
    expect(subject.kind).toBe("openalex.topic");
    expect(subject.title).toBe("Artificial Intelligence in Healthcare and Education");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("health-informatics");
    expect(subject.assignee).toBe("Health Informatics");
    expect(subject.url).toBe("https://openalex.org/T11636");
    expect(subject.priority).toBe(1);
    expect(subject.custom?.short_id).toBe("T11636");
    expect(subject.custom?.keywords).toEqual(topic.keywords);
  });

  it("extracts topic fields", () => {
    expect(titleFromTopic(topic)).toBe("Artificial Intelligence in Healthcare and Education");
    expect(descriptionFromTopic(topic)).toBe("Health Sciences > Medicine > Health Informatics | This cluster of papers explores the intersection of artificial intelligence and medicine. | works:131491 | citations:878875");
    expect(nativeStatus(topic)).toBe("health-informatics");
    expect(nativeStatus({ ...topic, subfield: { display_name: "Artificial Intelligence" } })).toBe("artificial-intelligence");
    expect(statusFromTopic({})).toBe("ready");
    expect(priorityFromTopic({ ...topic, cited_by_count: 120000 })).toBe(2);
    expect(priorityFromTopic({ ...topic, cited_by_count: 10 })).toBe(3);
    expect(priorityFromTopic({ ...topic, works_count: 0, cited_by_count: 0 })).toBe(4);
  });

  it("labels and filters topics", () => {
    expect(labelsFromTopic(config, topic)).toEqual([
      "openalex",
      "topic",
      "health-informatics",
      "search:artificial-intelligence-in-medicine",
      "domain:health-sciences",
      "field:medicine",
      "subfield:health-informatics",
      "keyword:artificial-intelligence",
      "keyword:machine-learning",
      "keyword:healthcare",
      "keyword:medical-imaging",
    ]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "health equity" }, { ...topic, description: `${topic.description} Health equity.` })).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "T14512" }, topic)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, topic)).toBe(false);
    expect(matchesFilters(config, topic, { labels_all: ["openalex", "field:medicine"] })).toBe(true);
  });

  it("normalizes timestamps and limits", () => {
    expect(toIso("2024-01-23T15:27:11")).toBe("2024-01-23T15:27:11.000Z");
    expect(toIso(undefined)).toBeUndefined();
    expect(listLimit({ limit: 5 }, 25)).toBe(5);
    expect(listLimit({ limit: 200 }, 25)).toBe(25);
  });
});
