export function PlaybackControls({ fast, onPause, onFast, onSkip }: {
  fast: boolean; onPause: () => void; onFast: () => void; onSkip: () => void;
}) {
  return <>
    <button onClick={onPause}>暂停</button>
    <button onClick={onFast} aria-pressed={fast}>{fast ? '速度 ×1.7' : '速度 ×1'}</button>
    <button onClick={onSkip}>跳过演出</button>
  </>;
}
