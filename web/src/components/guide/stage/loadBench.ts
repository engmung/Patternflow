// The first step needs the bench script as well as the device. Start both
// downloads together. React still mounts the bench after the device.
export const loadBench = () => import("./build/BuildStage");
