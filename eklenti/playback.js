// One watch per lesson, media source or launch screen. Only movement resets the retry budget.
class PlaybackWatch {
  constructor(key) {
    this.key = key;
    this.position = null;
    this.moving = false;
    this.changedAt = performance.now();
    this.lastAttempt = -Infinity;
    this.attempts = 0;
    this.userPaused = false;
    this.blocked = false;
  }

  observe(position) {
    if (Number.isFinite(position) && this.position !== null && position > this.position) {
      this.changedAt = performance.now();
      this.moving = true;
      this.attempts = 0;
      this.blocked = false;
    }
    this.position = position;
  }

  get stalled() {
    return performance.now() - this.changedAt >= 6000;
  }

  isPlaying(video) {
    return (
      !!video &&
      !video.paused &&
      !video.ended &&
      !video.seeking &&
      !video.error &&
      video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA &&
      this.moving &&
      !this.stalled
    );
  }

  tryStart() {
    const now = performance.now();
    if (this.blocked && !this.hadGesture && navigator.userActivation?.hasBeenActive)
      this.blocked = false;
    if (this.userPaused || this.blocked || this.attempts >= 3 || now - this.lastAttempt < 2500)
      return false;
    this.attempts++;
    this.lastAttempt = now;
    return true;
  }

  startMedia(video) {
    if (!this.tryStart()) return;
    // A ready decoder can stop advancing even while paused is false. Keep its current position.
    if (!video.paused) video.pause();
    video.play().catch((error) => {
      if (error.name === 'NotAllowedError' && video.paused) {
        this.blocked = true;
        this.hadGesture = navigator.userActivation?.hasBeenActive;
      }
    });
  }
}
