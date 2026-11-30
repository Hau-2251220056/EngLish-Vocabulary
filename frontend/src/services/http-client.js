import axios from "axios";

export const httpClient = axios.create({
  withCredentials: true,
});

httpClient.interceptors.response.use((response) => {
  const { method, url = "" } = response.config;
  const result = response.data?.data;
  const acceptedSrsRating = url === "/api/learning/events" && result?.reward?.replayed === false;
  const completedSession = result?.session?.state === "COMPLETED"
    && (/^\/api\/learning-sessions\/[^/]+\/complete$/.test(url)
      || url === "/api/learning/events" || url === "/api/quiz/answers");
  if (method === "post" && (acceptedSrsRating || completedSession)
    && result.replayed !== true && result.reward?.replayed !== true) {
    globalThis.window?.dispatchEvent(new Event("elvocab:learner-notifications-stale"));
  }
  return response;
});
