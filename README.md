# animus-subject-openalex-topics

OpenAlex topics subject backend plugin for Animus.

This plugin uses the public OpenAlex Topics API to expose research topics and their domain, field, and subfield hierarchy as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-openalex-topics
```

Optional environment:

- `OPENALEX_TOPIC_SEARCH`: topic search query, default `Artificial Intelligence in Medicine`
- `OPENALEX_API_URL`: API base URL, default `https://api.openalex.org`
- `OPENALEX_TOPIC_FILTER`: optional OpenAlex topics filter expression
- `OPENALEX_TOPIC_SORT`: optional OpenAlex topics sort expression
- `OPENALEX_TOPIC_LOCAL_QUERY`: local post-fetch text filter
- `OPENALEX_TOPIC_LIMIT`: max topics from 1 to 100, default `25`
- `OPENALEX_MAILTO`: optional contact email sent to the OpenAlex polite pool

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
