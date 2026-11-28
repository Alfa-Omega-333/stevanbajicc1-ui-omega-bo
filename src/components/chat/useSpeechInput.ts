'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type RecognitionConstructor = new () => Recognition;

function speechConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const noSubscription = () => () => {};

/**
 * Lets the visitor speak instead of type, in browsers that offer speech
 * recognition. The words appear in the input; the visitor still presses send.
 */
export function useSpeechInput(lang: string, onText: (text: string) => void) {
  // Whether the browser can do this is known only in the browser, never on the server.
  const supported = useSyncExternalStore(
    noSubscription,
    () => Boolean(speechConstructor()),
    () => false,
  );
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.stop(), []);

  const toggle = useCallback(() => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = speechConstructor();
    if (!Ctor) return;
    const instance = new Ctor();
    instance.lang = lang;
    instance.interimResults = true;
    instance.continuous = false;
    instance.onresult = (event) => {
      onText(Array.from(event.results, (result) => result[0].transcript).join(' '));
    };
    instance.onend = () => setListening(false);
    instance.onerror = () => setListening(false);
    recognition.current = instance;
    setListening(true);
    instance.start();
  }, [lang, listening, onText]);

  return { supported, listening, toggle };
}
