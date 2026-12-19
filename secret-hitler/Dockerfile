# Boardgame Night's copy of the Secret Hitler Online game server (Java). Players play in Boardgame Night's room page,
# which talks to this server's /game websocket; the stream follows it on /spectate. No page of its own.
FROM gradle:8.6.0-jdk17 AS build
WORKDIR /src
COPY backend/ .
RUN gradle -q jar --no-daemon

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /src/build/libs/secret-hitler-online.jar app.jar
ENV PORT=8080
EXPOSE 8080
CMD ["java", "-jar", "/app/app.jar"]
