import * as R from "ramda";
import { Cell, CellLoop, CellSink, Stream, StreamSink, Transaction } from "sodiumjs";

import pixi from "./pixi";
import { Button } from "./Button";
import { Ticker } from "../../../lib/time/Ticker";
import { SelfDisposingContainer } from "../../../lib/display/SelfDisposingContainer";
import { CanvasWidth, CanvasHeight } from "../../main/Main";

const WIDTH = 10;
const HEIGHT = 400;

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
        buttons.resetPosition.x = 500;
        this.addChild(buttons.resetPosition);

        const transport = pixi.Transport(WIDTH, HEIGHT);
        transport.y = CanvasHeight / 2 - HEIGHT / 2;
        this.addChild(transport);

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
            const loop_state = new CellSink({});
            const tempo_map = new CellSink({});

            const position_delta =
                time_delta_s.snapshot4(
                    position_loop,
                    loop_state,
                    tempo_map,
                    (time_delta, position, loop, tempo) =>
                    {
                        // TODO Use loop and tempo map state to express position in musical time.
                        return time_delta;
                    }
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
                position.listen(p => transport.x = p * 128),
            );
        });

        this._dispose = () => {
            unlisteners.forEach(unlistener => unlistener());
            this.removeChild(transport);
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
