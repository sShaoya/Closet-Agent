// Loaded into the app's server by verify.sh (node --import): today's weather is always 3 to 9 °C, without the network.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(
    typeof input === "string" || input instanceof URL ? input : input.url,
  );
  if (url.hostname !== "api.open-meteo.com") return realFetch(input, init);
  const time = [new Date().toLocaleDateString("en-CA")];
  return Promise.resolve(
    Response.json({
      daily: {
        time,
        apparent_temperature_min: [3],
        apparent_temperature_max: [9],
      },
    }),
  );
};
