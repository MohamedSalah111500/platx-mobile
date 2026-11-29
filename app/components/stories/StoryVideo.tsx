import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export type StoryVideoEventType = 'playing' | 'pause' | 'waiting' | 'ended' | 'error' | 'muted';

export interface StoryVideoEvent {
  type: StoryVideoEventType;
  time: number;
  duration: number;
}

interface StoryVideoProps {
  uri: string;
  playing: boolean;
  muted: boolean;
  onEvent: (event: StoryVideoEvent) => void;
}

const playerHtml = (uri: string, muted: boolean) =>
  `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>*{margin:0;padding:0}html,body{width:100%;height:100%;background:#000;overflow:hidden}video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}</style></head><body><video id="v" playsinline webkit-playsinline preload="auto"></video><script>
var v=document.getElementById('v');
function send(type){window.ReactNativeWebView.postMessage(JSON.stringify({type:type,time:v.currentTime||0,duration:isFinite(v.duration)?v.duration:0}));}
['playing','pause','waiting','ended','error'].forEach(function(name){v.addEventListener(name,function(){send(name);});});
window.storyControl=function(cmd){
if(cmd==='pause'){v.pause();return;}
if(cmd==='mute'){v.muted=true;return;}
if(cmd==='unmute'){v.muted=false;return;}
var p=v.play();
if(p&&p.catch){p.catch(function(){if(v.muted)return;v.muted=true;send('muted');v.play().catch(function(){});});}
};
v.muted=${muted ? 'true' : 'false'};
v.src=${JSON.stringify(uri).replace(/</g, '\\u003c')};
</script></body></html>`;

export function StoryVideo({ uri, playing, muted, onEvent }: StoryVideoProps) {
  const webView = useRef<WebView>(null);
  const ready = useRef(false);
  const initialMuted = useRef(muted);
  const html = useMemo(() => playerHtml(uri, initialMuted.current), [uri]);

  const send = (command: 'play' | 'pause' | 'mute' | 'unmute') =>
    webView.current?.injectJavaScript(`window.storyControl&&window.storyControl('${command}');true;`);

  useEffect(() => {
    if (ready.current) send(playing ? 'play' : 'pause');
  }, [playing]);

  useEffect(() => {
    if (ready.current) send(muted ? 'mute' : 'unmute');
  }, [muted]);

  const onLoadEnd = () => {
    ready.current = true;
    send(muted ? 'mute' : 'unmute');
    send(playing ? 'play' : 'pause');
  };

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as StoryVideoEvent;
      onEvent({ type: data.type, time: Number(data.time) || 0, duration: Number(data.duration) || 0 });
    } catch {
      onEvent({ type: 'error', time: 0, duration: 0 });
    }
  };

  return (
    <WebView
      ref={webView}
      source={{ html }}
      style={styles.video}
      containerStyle={styles.video}
      originWhitelist={['*']}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      onLoadEnd={onLoadEnd}
      onMessage={onMessage}
      onError={() => onEvent({ type: 'error', time: 0, duration: 0 })}
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  video: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
});
