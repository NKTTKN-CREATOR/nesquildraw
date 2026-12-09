export default {
  fetch(request, env) {
    return new URL(request.url).pathname.startsWith("/api/studio/")
      ? env.STUDIO_BOT.fetch(request)
      : env.ASSETS.fetch(request);
  }
};
