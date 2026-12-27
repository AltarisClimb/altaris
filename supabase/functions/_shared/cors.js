// CORS headers of the functions the app calls from the browser. Kept apart from push.ts,
// which cannot load without the notification keys (tests/functions.test.js).
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
