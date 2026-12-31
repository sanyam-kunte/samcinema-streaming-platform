-- DropIndex
DROP INDEX "Favorite_userId_movieId_tvShowId_key";

-- DropIndex
DROP INDEX "PlaybackProgress_userId_movieId_tvShowId_episodeId_key";

-- DropIndex
DROP INDEX "WatchlistItem_userId_movieId_tvShowId_key";

-- AlterTable
ALTER TABLE "Favorite" ADD COLUMN     "mediaKey" TEXT NOT NULL,
ADD COLUMN     "mediaType" TEXT NOT NULL DEFAULT 'movie';

-- AlterTable
ALTER TABLE "Featured" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "backdropPath" TEXT,
ADD COLUMN     "badge" TEXT,
ADD COLUMN     "overview" TEXT,
ADD COLUMN     "posterPath" TEXT,
ADD COLUMN     "priority" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Movie" ADD COLUMN     "status" TEXT,
ADD COLUMN     "tagline" TEXT;

-- AlterTable
ALTER TABLE "PlaybackProgress" ADD COLUMN     "mediaType" TEXT NOT NULL DEFAULT 'movie',
ADD COLUMN     "progressKey" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TVShow" ADD COLUMN     "numberOfEpisodes" INTEGER,
ADD COLUMN     "numberOfSeasons" INTEGER,
ADD COLUMN     "status" TEXT,
ADD COLUMN     "tagline" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "displayName" TEXT;

-- AlterTable
ALTER TABLE "UserPreference" ADD COLUMN     "autoplayNext" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'IN';

-- AlterTable
ALTER TABLE "VideoAsset" ADD COLUMN     "assetType" TEXT NOT NULL DEFAULT 'movie',
ADD COLUMN     "audioTracks" JSONB,
ADD COLUMN     "hlsUrl" TEXT,
ADD COLUMN     "playbackReady" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requireSignedUrls" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "subtitles" JSONB,
ADD COLUMN     "thumbnailUrl" TEXT,
ADD COLUMN     "viewCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "WatchHistory" ADD COLUMN     "completed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "durationSec" DOUBLE PRECISION,
ADD COLUMN     "mediaType" TEXT NOT NULL DEFAULT 'movie';

-- AlterTable
ALTER TABLE "WatchlistItem" ADD COLUMN     "mediaKey" TEXT NOT NULL,
ADD COLUMN     "mediaType" TEXT NOT NULL DEFAULT 'movie';

-- CreateTable
CREATE TABLE "NewsletterSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterSubscriber_email_key" ON "NewsletterSubscriber"("email");

-- CreateIndex
CREATE INDEX "Favorite_userId_createdAt_idx" ON "Favorite"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Favorite_userId_mediaKey_key" ON "Favorite"("userId", "mediaKey");

-- CreateIndex
CREATE UNIQUE INDEX "Featured_tmdbId_mediaType_key" ON "Featured"("tmdbId", "mediaType");

-- CreateIndex
CREATE INDEX "Movie_title_idx" ON "Movie"("title");

-- CreateIndex
CREATE INDEX "PlaybackProgress_userId_updatedAt_idx" ON "PlaybackProgress"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlaybackProgress_userId_progressKey_key" ON "PlaybackProgress"("userId", "progressKey");

-- CreateIndex
CREATE INDEX "TVShow_name_idx" ON "TVShow"("name");

-- CreateIndex
CREATE INDEX "VideoAsset_movieId_idx" ON "VideoAsset"("movieId");

-- CreateIndex
CREATE INDEX "VideoAsset_tvShowId_idx" ON "VideoAsset"("tvShowId");

-- CreateIndex
CREATE INDEX "VideoAsset_episodeId_idx" ON "VideoAsset"("episodeId");

-- CreateIndex
CREATE INDEX "VideoAsset_status_idx" ON "VideoAsset"("status");

-- CreateIndex
CREATE INDEX "WatchHistory_userId_watchedAt_idx" ON "WatchHistory"("userId", "watchedAt");

-- CreateIndex
CREATE INDEX "WatchlistItem_userId_createdAt_idx" ON "WatchlistItem"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WatchlistItem_userId_mediaKey_key" ON "WatchlistItem"("userId", "mediaKey");

-- AddForeignKey
ALTER TABLE "WatchHistory" ADD CONSTRAINT "WatchHistory_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "Episode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

