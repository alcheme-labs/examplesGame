import { Room, RoomEvent, Track, type RemoteParticipant, type RemoteTrack, type RemoteTrackPublication } from "livekit-client";

import type {
  AlchemeVoiceProviderClient,
  AlchemeVoiceProviderConnection,
  AlchemeVoiceProviderJoinInput,
  AlchemeVoiceProviderParticipant
} from "./alchemeVoiceRoomAdapter";
import { createLiveKitDataChannel } from "./liveKitDataChannel";

export function createBrowserLiveKitVoiceProviderClient(): AlchemeVoiceProviderClient {
  return {
    async join(input: AlchemeVoiceProviderJoinInput): Promise<AlchemeVoiceProviderConnection> {
      if (input.provider !== "livekit") {
        throw new Error(`Unsupported voice provider: ${input.provider}`);
      }
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Browser microphone APIs are unavailable");
      }

      const room = new Room({
        adaptiveStream: true,
        dynacast: true
      });
      await room.connect(input.url, input.token, { autoSubscribe: input.canSubscribe });
      const remoteAudio = new RemoteAudioOutput(room);

      if (input.canPublishAudio) {
        await room.localParticipant.setMicrophoneEnabled(true);
      }
      await remoteAudio.startPlayback();

      return new BrowserLiveKitVoiceConnection(room, input, remoteAudio);
    }
  };
}

class BrowserLiveKitVoiceConnection implements AlchemeVoiceProviderConnection {
  readonly dataChannel;

  constructor(
    private readonly room: Room,
    private readonly input: AlchemeVoiceProviderJoinInput,
    private readonly remoteAudio: RemoteAudioOutput
  ) {
    this.dataChannel = createLiveKitDataChannel(room);
  }

  async leave() {
    this.remoteAudio.dispose();
    await this.room.disconnect();
  }

  async setMicrophoneMuted(muted: boolean) {
    if (!this.input.canPublishAudio) {
      return;
    }
    await this.room.localParticipant.setMicrophoneEnabled(!muted);
  }

  getParticipants(): AlchemeVoiceProviderParticipant[] {
    const localIdentity = this.room.localParticipant.identity;
    const participants: AlchemeVoiceProviderParticipant[] = [
      {
        walletPubkey: localIdentity,
        displayName: this.room.localParticipant.name || undefined,
        muted: !this.room.localParticipant.isMicrophoneEnabled,
        mutedBySelf: !this.room.localParticipant.isMicrophoneEnabled,
        speaking: this.room.localParticipant.isSpeaking
      }
    ];

    participants.push(...this.remoteAudio.getRemoteParticipants());

    return participants;
  }
}

class RemoteAudioOutput {
  private readonly elements = new Map<string, HTMLMediaElement>();
  private readonly knownRemoteParticipants = new Map<string, AlchemeVoiceProviderParticipant>();
  private readonly container: HTMLDivElement | null;

  constructor(private readonly room: Room) {
    this.container = createAudioContainer();
    this.room.on(RoomEvent.ParticipantConnected, this.handleParticipantConnected);
    this.room.on(RoomEvent.ParticipantDisconnected, this.handleParticipantDisconnected);
    this.room.on(RoomEvent.TrackPublished, this.handleTrackPublished);
    this.room.on(RoomEvent.TrackSubscribed, this.handleTrackSubscribed);
    this.room.on(RoomEvent.TrackUnsubscribed, this.handleTrackUnsubscribed);
    this.attachExistingAudioTracks();
    this.writeDebugState();
  }

  async startPlayback() {
    try {
      await this.room.startAudio();
    } catch {
      // Browsers may require another direct user gesture; attached audio will retry on track subscription.
    }
    for (const element of this.elements.values()) {
      void element.play().catch(() => undefined);
    }
  }

  dispose() {
    this.room.off(RoomEvent.ParticipantConnected, this.handleParticipantConnected);
    this.room.off(RoomEvent.ParticipantDisconnected, this.handleParticipantDisconnected);
    this.room.off(RoomEvent.TrackPublished, this.handleTrackPublished);
    this.room.off(RoomEvent.TrackSubscribed, this.handleTrackSubscribed);
    this.room.off(RoomEvent.TrackUnsubscribed, this.handleTrackUnsubscribed);
    for (const [key, element] of this.elements) {
      this.detachElement(key, element);
    }
    this.container?.remove();
  }

  getRemoteParticipants() {
    for (const participant of this.room.remoteParticipants.values()) {
      this.rememberRemoteParticipant(participant);
      this.subscribeToParticipantAudio(participant);
    }
    this.writeDebugState();
    return Array.from(this.knownRemoteParticipants.values());
  }

  private readonly handleParticipantConnected = (participant: RemoteParticipant) => {
    this.rememberRemoteParticipant(participant);
    this.subscribeToParticipantAudio(participant);
    this.writeDebugState();
  };

  private readonly handleParticipantDisconnected = (participant: RemoteParticipant) => {
    this.knownRemoteParticipants.delete(participant.identity);
    this.writeDebugState();
  };

  private readonly handleTrackPublished = (
    publication: RemoteTrackPublication,
    participant: RemoteParticipant
  ) => {
    this.rememberRemoteParticipant(participant);
    this.subscribeToAudioPublication(publication);
    this.writeDebugState();
  };

  private readonly handleTrackSubscribed = (
    track: RemoteTrack,
    publication: RemoteTrackPublication,
    participant: RemoteParticipant
  ) => {
    this.rememberRemoteParticipant(participant);
    this.subscribeToAudioPublication(publication);
    this.attachAudioTrack(track, publication.trackSid);
    this.writeDebugState();
  };

  private readonly handleTrackUnsubscribed = (
    track: RemoteTrack,
    publication: RemoteTrackPublication,
    _participant: RemoteParticipant
  ) => {
    const key = getTrackKey(track, publication.trackSid);
    const element = this.elements.get(key);
    if (element) {
      this.detachElement(key, element);
    }
    this.writeDebugState();
  };

  private attachExistingAudioTracks() {
    for (const participant of this.room.remoteParticipants.values()) {
      this.rememberRemoteParticipant(participant);
      this.subscribeToParticipantAudio(participant);
      for (const publication of participant.audioTrackPublications.values()) {
        if (publication.track) {
          this.attachAudioTrack(publication.track, publication.trackSid);
        }
      }
    }
  }

  private subscribeToParticipantAudio(participant: RemoteParticipant) {
    for (const publication of participant.audioTrackPublications.values()) {
      this.subscribeToAudioPublication(publication);
    }
  }

  private subscribeToAudioPublication(publication: RemoteTrackPublication) {
    if (publication.kind !== Track.Kind.Audio) {
      return;
    }
    publication.setSubscribed(true);
  }

  private attachAudioTrack(track: RemoteTrack, fallbackKey: string) {
    if (track.kind !== Track.Kind.Audio) {
      return;
    }

    const key = getTrackKey(track, fallbackKey);
    if (this.elements.has(key)) {
      return;
    }

    const element = track.attach();
    element.autoplay = true;
    element.setAttribute("data-livekit-remote-audio", key);
    element.style.display = "none";
    this.container?.appendChild(element);
    this.elements.set(key, element);
    void element.play().catch(() => undefined);
    this.writeDebugState();
  }

  private rememberRemoteParticipant(participant: RemoteParticipant) {
    const audioPublications = Array.from(participant.audioTrackPublications.values());
    this.knownRemoteParticipants.set(participant.identity, {
      walletPubkey: participant.identity,
      displayName: participant.name || undefined,
      speaking: participant.isSpeaking,
      muted: audioPublications.length > 0 && audioPublications.every((publication) => publication.isMuted)
    });
  }

  private detachElement(key: string, element: HTMLMediaElement) {
    this.elements.delete(key);
    element.pause();
    element.remove();
  }

  private writeDebugState() {
    if (typeof window === "undefined") {
      return;
    }
    (window as Window & {
      __lastIgnitionLiveKitAudio?: {
        audioElements: number;
        remoteParticipants: string[];
        subscribedAudioTracks: number;
      };
    }).__lastIgnitionLiveKitAudio = {
      audioElements: this.elements.size,
      remoteParticipants: Array.from(this.knownRemoteParticipants.keys()),
      subscribedAudioTracks: Array.from(this.room.remoteParticipants.values()).reduce(
        (count, participant) =>
          count + Array.from(participant.audioTrackPublications.values()).filter((publication) => publication.isSubscribed).length,
        0
      )
    };
  }
}

function createAudioContainer() {
  if (typeof document === "undefined") {
    return null;
  }

  const container = document.createElement("div");
  container.setAttribute("data-livekit-audio-output", "true");
  container.style.display = "none";
  document.body.appendChild(container);
  return container;
}

function getTrackKey(track: RemoteTrack, fallbackKey: string) {
  return track.sid ?? fallbackKey;
}
