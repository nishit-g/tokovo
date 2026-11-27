import type { StructuredTextInputOptions } from "@tokovo/ir";
import { parseTimeToFrames } from "@tokovo/dsl";
import { IMESSAGE_APP_ID } from "../constants.js";
import type {
  IMessageAttachment,
  IMessageBubbleEffect,
  IMessageScreenEffect,
  IMessageTapbackType,
  IMessageLinkPreview,
  MessageReference,
  VoiceAttachment,
  ContactAttachment,
  CalendarAttachment,
} from "../types/index.js";
import type { IMessageTrackEvent } from "../types/index.js";
import type { IMessageConversation, IMessageParticipant } from "../types/index.js";

type GetDeclarationOrder = () => number;

type PayloadInput<T> = T | ((order: number) => T);

function resolvePayload<T>(payload: PayloadInput<T>, order: number): T {
  return typeof payload === "function" ? (payload as (o: number) => T)(order) : payload;
}

function createMessageId(frame: number, order: number) {
  return `msg-${frame}-${order}`;
}

function createConversationId(frame: number, order: number) {
  return `conv-${frame}-${order}`;
}

export interface IMessageInputIntent {
  deviceId: string;
  fieldId: "composer";
  submitFrame: number;
  text: string;
  input: StructuredTextInputOptions;
}

type AddIMessageInputIntent = (intent: IMessageInputIntent) => void;

export interface SendMessageInput {
  input?: StructuredTextInputOptions;
  sentAt?: number;
  deliveredAt?: number;
  readAt?: number;
  text?: string;
  attachments?: IMessageAttachment[];
  messageId?: string;
  replyTo?: MessageReference;
  mentions?: string[];
  effect?: IMessageBubbleEffect;
}

export interface ReceiveMessageInput {
  sentAt?: number;
  from: string;
  text?: string;
  attachments?: IMessageAttachment[];
  messageId?: string;
  replyTo?: MessageReference;
  mentions?: string[];
  silent?: boolean;
}

export interface TapbackInput {
  type: IMessageTapbackType;
  messageId?: string;
  messageRef?: MessageReference;
  fromMe?: boolean;
}

export interface SendWithEffectInput {
  text?: string;
  bubbleEffect?: IMessageBubbleEffect;
  screenEffect?: IMessageScreenEffect;
  messageId?: string;
}

export interface SendLinkInput {
  url: string;
  preview?: Omit<IMessageLinkPreview, "url">;
  text?: string;
  messageId?: string;
}

export interface SendAudioInput {
  url: string;
  duration: number;
  waveform?: number[];
  messageId?: string;
}

export interface SendContactInput {
  name: string;
  phone?: string;
  email?: string;
  avatarUrl?: string;
  messageId?: string;
}

export interface SendCalendarInput {
  title: string;
  startDate: string;
  endDate?: string;
  location?: string;
  isAllDay?: boolean;
  messageId?: string;
}

export class IMessagePointBuilder {
  constructor(
    private _frame: number,
    private _deviceId: string,
    private _conversationId: string,
    private _events: IMessageTrackEvent[],
    private _getOrder: GetDeclarationOrder,
    private _setConversationId?: (id: string) => void,
    private _addInputIntent?: AddIMessageInputIntent,
  ) {}

  private _push<T extends IMessageTrackEvent["type"]>(
    type: T,
    payload: PayloadInput<Extract<IMessageTrackEvent, { type: T }>["payload"]>,
    duration?: number,
  ) {
    const order = this._getOrder();
    const resolvedPayload = resolvePayload(payload, order);
    this._events.push({
      kind: "APP",
      appId: IMESSAGE_APP_ID,
      type,
      payload: resolvedPayload,
      at: this._frame,
      duration: duration ?? 0,
      deviceId: this._deviceId,
      conversationId: this._conversationId,
      _declarationOrder: order,
    } as IMessageTrackEvent);
  }

  createConversation(conversation: Partial<IMessageConversation>) {
    this._push("IMESSAGE_CONVERSATION_CREATE", (order) => ({
      conversation: {
        id: conversation.id ?? createConversationId(this._frame, order),
        title: conversation.title,
        avatar: conversation.avatar,
        transport: conversation.transport ?? "imessage",
        participants: conversation.participants ?? [],
        messages: conversation.messages ?? [],
        typing: conversation.typing ?? {},
        unreadCount: conversation.unreadCount ?? 0,
        isGroup: conversation.isGroup ?? false,
      },
    }));
  }

  updateConversation(conversationId: string, update: Partial<IMessageConversation>) {
    this._push("IMESSAGE_CONVERSATION_UPDATE", {
      conversationId,
      title: update.title,
      avatar: update.avatar,
      transport: update.transport,
    });
  }

  openConversation(conversationId: string) {
    this._push("IMESSAGE_CONVERSATION_OPEN", { conversationId });
    // Update parent builder's conversationId for subsequent events
    this._conversationId = conversationId;
    if (this._setConversationId) {
      this._setConversationId(conversationId);
    }
  }

  sendMessage(input: SendMessageInput) {
    if (input.input) {
      if (!this._addInputIntent)
        throw new Error(
          "IMESSAGE_INPUT_UNAVAILABLE: use the episode iMessage track to author structured input",
        );
      this._addInputIntent({
        deviceId: this._deviceId,
        fieldId: "composer",
        submitFrame: this._frame,
        text: input.text ?? "",
        input: input.input,
      });
    }
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      text: input.text,
      attachments: input.attachments,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      replyTo: input.replyTo,
      mentions: input.mentions,
      effect: input.effect,
      sentAt: input.sentAt,
      deliveredAt: input.deliveredAt,
      readAt: input.readAt,
    }));
  }

  receiveMessage(input: ReceiveMessageInput) {
    this._push("IMESSAGE_MESSAGE_RECEIVE", (order) => ({
      conversationId: this._conversationId,
      from: input.from,
      text: input.text,
      attachments: input.attachments,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      replyTo: input.replyTo,
      mentions: input.mentions,
      silent: input.silent,
      sentAt: input.sentAt,
    }));
  }

  send(text: string, options?: Omit<SendMessageInput, "text">) {
    this.sendMessage({ text, ...options });
  }

  receive(from: string, text: string, options?: Omit<ReceiveMessageInput, "from" | "text">) {
    this.receiveMessage({ from, text, ...options });
  }

  sendMedia(attachments: IMessageAttachment[], options?: Omit<SendMessageInput, "attachments">) {
    this.sendMessage({ attachments, ...options });
  }

  receiveMedia(
    from: string,
    attachments: IMessageAttachment[],
    options?: Omit<ReceiveMessageInput, "attachments" | "from">,
  ) {
    this.receiveMessage({ from, attachments, ...options });
  }

  typing(actor: string, isTyping: boolean) {
    if (isTyping) {
      this.typingStart(actor);
    } else {
      this.typingEnd(actor);
    }
  }

  editMessage(messageId: string, newText: string) {
    this._push("IMESSAGE_MESSAGE_EDIT", {
      conversationId: this._conversationId,
      messageId,
      newText,
    });
  }

  deleteMessage(messageId: string, deletedForEveryone = true) {
    this._push("IMESSAGE_MESSAGE_DELETE", {
      conversationId: this._conversationId,
      messageId,
      deletedForEveryone,
    });
  }

  setMessageStatus(messageId: string, status: "sending" | "sent" | "delivered" | "read") {
    this._push("IMESSAGE_MESSAGE_STATUS_SET", {
      conversationId: this._conversationId,
      messageId,
      status,
    });
  }

  tapback(input: TapbackInput) {
    this._push("IMESSAGE_TAPBACK_ADD", {
      conversationId: this._conversationId,
      messageId: input.messageId,
      messageRef: input.messageRef,
      type: input.type,
      fromMe: input.fromMe ?? true,
    });
  }

  removeTapback(input: TapbackInput) {
    this._push("IMESSAGE_TAPBACK_REMOVE", {
      conversationId: this._conversationId,
      messageId: input.messageId,
      messageRef: input.messageRef,
      type: input.type,
      fromMe: input.fromMe ?? true,
    });
  }

  typingStart(actor: string) {
    this._push("IMESSAGE_TYPING_START", {
      conversationId: this._conversationId,
      actor,
    });
  }

  typingEnd(actor: string) {
    this._push("IMESSAGE_TYPING_END", {
      conversationId: this._conversationId,
      actor,
    });
  }

  read(messageId?: string) {
    this._push("IMESSAGE_MESSAGE_READ", {
      conversationId: this._conversationId,
      messageId,
    });
  }

  addGroupMember(member: IMessageParticipant, actor?: string) {
    this._push("IMESSAGE_GROUP_MEMBER_ADD", {
      conversationId: this._conversationId,
      member,
      actor,
    });
  }

  removeGroupMember(memberId: string, memberName?: string, actor?: string) {
    this._push("IMESSAGE_GROUP_MEMBER_REMOVE", {
      conversationId: this._conversationId,
      memberId,
      memberName,
      actor,
    });
  }

  changeGroupName(name: string, actor?: string) {
    this._push("IMESSAGE_GROUP_NAME_CHANGE", {
      conversationId: this._conversationId,
      name,
      actor,
    });
  }

  changeGroupAvatar(avatar: string, actor?: string) {
    this._push("IMESSAGE_GROUP_AVATAR_CHANGE", {
      conversationId: this._conversationId,
      avatar,
      actor,
    });
  }

  setScreen(screen: "list" | "chat" | "info" | "media") {
    this._push("IMESSAGE_SET_SCREEN", {
      screen,
      conversationId: this._conversationId,
    });
  }

  setDraft(text: string) {
    this._push("IMESSAGE_SET_DRAFT", {
      conversationId: this._conversationId,
      text,
    });
  }

  clearDraft() {
    this._push("IMESSAGE_CLEAR_DRAFT", {
      conversationId: this._conversationId,
      text: "",
    });
  }

  setThemeMode(mode: "light" | "dark") {
    this._push("IMESSAGE_SET_THEME_MODE", { mode });
  }

  /** Send message with screen effect (balloons, confetti, etc.) */
  sendWithEffect(input: SendWithEffectInput) {
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      text: input.text,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      effect: input.bubbleEffect,
    }));
    if (input.screenEffect) {
      this._push("IMESSAGE_SCREEN_EFFECT", {
        effect: input.screenEffect,
        conversationId: this._conversationId,
      });
    }
  }

  /** Send link with rich preview */
  sendLink(input: SendLinkInput) {
    const preview = { url: input.url, ...input.preview };
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      text: input.text ?? input.url,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      attachments: [{ kind: "link" as const, preview }],
    }));
  }

  /** Send audio/voice message */
  sendAudio(input: SendAudioInput) {
    const attachment: VoiceAttachment = {
      kind: "voice",
      url: input.url,
      duration: input.duration,
      waveform: input.waveform,
    };
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      attachments: [attachment],
    }));
  }

  /** Send contact card */
  sendContact(input: SendContactInput) {
    const attachment: ContactAttachment = {
      kind: "contact",
      name: input.name,
      phone: input.phone,
      email: input.email,
      avatarUrl: input.avatarUrl,
    };
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      attachments: [attachment],
    }));
  }

  /** Send calendar invite */
  sendCalendar(input: SendCalendarInput) {
    const attachment: CalendarAttachment = {
      kind: "calendar",
      title: input.title,
      startDate: input.startDate,
      endDate: input.endDate,
      location: input.location,
      isAllDay: input.isAllDay,
    };
    this._push("IMESSAGE_MESSAGE_SEND", (order) => ({
      conversationId: this._conversationId,
      messageId: input.messageId ?? createMessageId(this._frame, order),
      attachments: [attachment],
    }));
  }

  /** Unsend a message with poof animation */
  unsend(messageId: string) {
    this._push("IMESSAGE_MESSAGE_UNSEND", {
      conversationId: this._conversationId,
      messageId,
    });
  }

  /** Start search within conversation */
  search(query: string) {
    this._push("IMESSAGE_SEARCH_START", { query });
  }

  /** Clear search */
  clearSearch() {
    this._push("IMESSAGE_SEARCH_CLEAR", {});
  }

  /** Trigger screen effect */
  screenEffect(
    effect:
      | "balloons"
      | "confetti"
      | "lasers"
      | "fireworks"
      | "celebration"
      | "echo"
      | "spotlight"
      | "love",
  ) {
    this._push("IMESSAGE_SCREEN_EFFECT", {
      effect,
      conversationId: this._conversationId,
    });
  }
}

export class IMessageTrackBuilder {
  _events: IMessageTrackEvent[] = [];
  private _currentFrame = 0;
  private _conversationId = "";

  constructor(
    private _fps: number,
    private _deviceId: string,
    conversationId: string,
    private _getOrder: GetDeclarationOrder,
    private _addInputIntent?: AddIMessageInputIntent,
  ) {
    this._conversationId = conversationId;
  }

  private _point() {
    return new IMessagePointBuilder(
      this._currentFrame,
      this._deviceId,
      this._conversationId,
      this._events,
      this._getOrder,
      (id) => {
        this._conversationId = id;
      },
      this._addInputIntent,
    );
  }

  at(time: string | number): IMessagePointBuilder {
    this._currentFrame = parseTimeToFrames(time, this._fps);
    return this._point();
  }

  span(start: string | number, end: string | number): IMessagePointBuilder {
    const startFrame = parseTimeToFrames(start, this._fps);
    const endFrame = parseTimeToFrames(end, this._fps);
    const _duration = Math.max(0, endFrame - startFrame);
    this._currentFrame = startFrame;
    return new IMessagePointBuilder(
      startFrame,
      this._deviceId,
      this._conversationId,
      this._events,
      this._getOrder,
      (id) => {
        this._conversationId = id;
      },
      this._addInputIntent,
    );
  }

  openConversation(conversationId: string) {
    this._conversationId = conversationId;
    this._point().openConversation(conversationId);
    return this;
  }

  send(text: string, options?: Omit<SendMessageInput, "text">) {
    this._point().sendMessage({ text, ...options });
    return this;
  }

  receive(from: string, text: string, options?: Omit<ReceiveMessageInput, "from" | "text">) {
    this._point().receiveMessage({ from, text, ...options });
    return this;
  }

  sendMedia(attachments: IMessageAttachment[], options?: Omit<SendMessageInput, "attachments">) {
    this._point().sendMessage({ attachments, ...options });
    return this;
  }

  receiveMedia(
    from: string,
    attachments: IMessageAttachment[],
    options?: Omit<ReceiveMessageInput, "attachments" | "from">,
  ) {
    this._point().receiveMessage({ from, attachments, ...options });
    return this;
  }

  typing(actor: string, isTyping: boolean) {
    if (isTyping) {
      this._point().typingStart(actor);
    } else {
      this._point().typingEnd(actor);
    }
    return this;
  }

  tapback(input: TapbackInput) {
    this._point().tapback(input);
    return this;
  }

  read(messageId?: string) {
    this._point().read(messageId);
    return this;
  }

  getEvents() {
    return this._events;
  }
}

export function createIMessageTrackBuilder(
  fps: number,
  deviceId: string,
  conversationId: string,
  getOrder: GetDeclarationOrder,
  addInputIntent?: AddIMessageInputIntent,
) {
  return new IMessageTrackBuilder(fps, deviceId, conversationId, getOrder, addInputIntent);
}
