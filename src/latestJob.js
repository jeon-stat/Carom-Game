// At most one active job and one replaceable latest request. No unbounded queue.
export class LatestJob {
  constructor(worker, receive, publishActive = false, cancelSuperseded = false) {
    this.worker = worker;
    this.receive = receive;
    this.publishActive = publishActive;
    this.cancelSuperseded=cancelSuperseded;
    this.active = null;
    this.pending = null;
    worker.onmessage = ({ data }) => {
      this.active = null;
      if (this.publishActive || !this.pending) this.receive(data);
      this.flush();
    };
    worker.onerror = () => {
      const key = this.active?.key;
      this.active = null;
      this.receive({ key, error: "자세 계산을 완료하지 못했습니다." });
      this.flush();
    };
  }
  request(job) {
    this.pending = job;
    if(this.cancelSuperseded && this.active && !this.active.cancelSent) {
      this.active.cancelSent=true;
      this.worker.postMessage({cancel:true,key:this.active.key});
    }
    this.flush();
  }
  flush() {
    if (this.active || !this.pending) return;
    this.active = this.pending;
    this.pending = null;
    this.worker.postMessage(this.active);
  }
  dispose() {
    this.worker.terminate();
    this.active = this.pending = null;
  }
}
