import * as R from "ramda";
import { Cell, CellLoop, CellSink, Stream, StreamSink, Transaction } from "sodiumjs";

import pixi from "./pixi";
import { Button } from "./Button";
import { Ticker } from "../../../lib/time/Ticker";
import { SelfDisposingContainer } from "../../../lib/display/SelfDisposingContainer";
import { CanvasWidth, CanvasHeight } from "../../main/Main";

const WIDTH = 10;
const HEIGHT = 400;
const PIXELS_PER_SECOND = 128;

interface Motion {
    x:number;
    v:number;
}

function c_accumulator<T>(stream, updateFn, initialValue) {
    const cLoop = new CellLoop<T>();
    const sCounter = stream.snapshot(cLoop, updateFn);
    cLoop.loop(sCounter.hold(initialValue));
    return cLoop;
}

function s_accumulator<T>(stream, updateFn, initialValue) {
    const cLoop = new CellLoop<T>();
    const sCounter = stream.snapshot(cLoop, updateFn);
    cLoop.loop(sCounter.hold(initialValue));
    return sCounter;
}

function counter(stream, initialValue = 0) {
    return s_accumulator(stream, (counter, _) => counter + 1, initialValue);
}

function deltaAccumulator(streamDelta, streamReset) {
    const cLoop = new CellLoop<number>();
    const sUpdate = streamDelta.snapshot(cLoop, (a, b) => a + b);
    const sHold = sUpdate.merge(streamReset, (a, b) => b);
    const cHold = sHold.hold(0);
    cLoop.loop(cHold);
    return cHold;
}

function onPressed(button) {
    return button.sPressed.filter(x => x === true);
}

class ControlKeyStream {
    private _sCtrl:StreamSink<boolean> = new StreamSink();

    constructor() {
        document.addEventListener('keydown', this.ctrlDown);
        document.addEventListener('keyup', this.ctrlUp);
    }

    public get stream(): Stream<boolean> {
        return this._sCtrl;
    }

    private ctrlDown = event => event.key === 'Control' && this._sCtrl.send(true);
    private ctrlUp = event => event.key === 'Control' && this._sCtrl.send(false);

    dispose() {
        document.removeEventListener('keyup', this.ctrlUp);
        document.removeEventListener('keydown', this.ctrlDown);
    }
}

type LoopState =
    { begin: number; end: number; }
    | null;

const hardcoded_loop: LoopState = { begin: 1.0, end: 2.0 };

type TempoMap = {} | null;

const isLoopEndOvershoot = (loop: LoopState, position_before: number, position_after: number) =>
    loop && position_before < loop.end && position_after >= loop.end;

const wrapLoop = (loop: LoopState, position_delta: number) =>
    loop
        ? position_delta - (loop.end - loop.begin)
        : position_delta;

function positionSnapshot(
  timeDelta: number,
  position: number,
  loopState: LoopState,
  tempoMap: TempoMap
)
{
  // TODO Use tempo map.
  // TODO Express position in musical time.

  if (isLoopEndOvershoot(loopState, position, position + timeDelta))
      return wrapLoop(loopState, timeDelta);

  return timeDelta;
}

export class Transport extends SelfDisposingContainer {
    private _dispose: () => void;

    constructor() {
        super();

        const controlKey = new ControlKeyStream();

        const buttons = {
            videoFrame: new Button("Video frame"),
            sampleRate: new Button("Sample rate"),
            audioFrame: new Button("Audio frame", controlKey.stream),
            resetPosition: new Button("Reset position"),
            loopEnabled: new Button("Loop enabled"),
        };
        buttons.videoFrame.y = CanvasHeight / 4 - HEIGHT / 4;
        this.addChild(buttons.videoFrame);

        buttons.sampleRate.y = CanvasHeight / 4 - HEIGHT / 4;
        buttons.sampleRate.x = 160;
        this.addChild(buttons.sampleRate);

        buttons.audioFrame.y = CanvasHeight / 4 - HEIGHT / 4;
        buttons.audioFrame.x = 320;
        this.addChild(buttons.audioFrame);

        buttons.resetPosition.y = CanvasHeight / 4 - HEIGHT / 4;
        buttons.resetPosition.x = 480;
        this.addChild(buttons.resetPosition);

        buttons.loopEnabled.y = CanvasHeight / 4 - HEIGHT / 4;
        buttons.loopEnabled.x = 660;
        this.addChild(buttons.loopEnabled);

        const transport = pixi.Transport(WIDTH, HEIGHT);
        transport.y = CanvasHeight / 2 - HEIGHT / 2;
        this.addChild(transport);

        const loopOverlay = pixi.Loop(
            hardcoded_loop.begin * PIXELS_PER_SECOND,
            hardcoded_loop.end * PIXELS_PER_SECOND,
            HEIGHT
        );
        loopOverlay.y = transport.y;
        this.addChild(loopOverlay);

        const unlisteners = new Array<() => void>();

        const ticker = new Ticker();

        Transaction.run((): void => {
            const current_sample_rate: Cell<number> =
                onPressed(buttons.sampleRate)
                    .map(() => 48000)
                    .hold(0);

            const time_delta_s =
                Cell.switchS<number>(
                    controlKey.stream
                        .hold(false)
                        .map(control => control
                             ? ticker.sTicks
                             : onPressed(buttons.audioFrame)
                        )
                ).map(() => 512)
                    .snapshot(current_sample_rate, (a, b) => a / b)
                    .filter(Number.isFinite);

            const position_loop = new CellLoop<number>();

            const loop_state: Cell<LoopState> =
                buttons.loopEnabled
                    .sPressed
                    .map(pressed => pressed ? hardcoded_loop : null)
                    .hold(null);
            const tempo_map = new CellSink<TempoMap>(null);

            unlisteners.push(
                loop_state.listen(state => {
                    loopOverlay.alpha = state ? 1.0 : 0.2;
                })
            );

            const position_delta =
                time_delta_s.snapshot4(
                    position_loop,
                    loop_state,
                    tempo_map,
                    positionSnapshot
                )

            const position = deltaAccumulator(
                position_delta,
                onPressed(buttons.resetPosition).map(() => 0)
            );

            position_loop.loop(position);

            const accumulator_input =
                time_delta_s
                    .snapshot(current_sample_rate, (a, b) => a / b)
                    .filter(Number.isFinite);

            unlisteners.push(
                position.listen(p => transport.x = p * PIXELS_PER_SECOND),
            );
        });

        this._dispose = () => {
            unlisteners.forEach(unlistener => unlistener());
            this.removeChild(loopOverlay);
            this.removeChild(transport);
            this.removeChild(buttons.loopEnabled);
            this.removeChild(buttons.resetPosition);
            this.removeChild(buttons.audioFrame);
            this.removeChild(buttons.sampleRate);
            this.removeChild(buttons.videoFrame);
            controlKey.dispose();
        }
    }

    dispose() {
        this._dispose();
    }
}
