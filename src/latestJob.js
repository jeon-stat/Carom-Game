// At most one active job and one replaceable latest request. No unbounded queue.
export class LatestJob {
  constructor(worker, receive, publishActive = false, cancelSuperseded = false, options = {}) {
    this.worker = worker;
    this.receive = receive;
    this.publishActive = publishActive;
    this.cancelSuperseded=cancelSuperseded;
    this.active = null;
    this.pending = null;
    this.serial=0;this.options=options;this.timer=null;
    this.attach(worker);
  }
  attach(worker) {
    this.worker=worker;
    worker.onmessage = ({ data }) => {
      if(worker!==this.worker || !this.active ||
        (data.jobId!==undefined ? data.jobId!==this.active.jobId : data.key!==this.active.key))return;
      clearTimeout(this.timer);
      this.active = null;
      if (this.publishActive || !this.pending) this.receive(data);
      this.flush();
    };
    worker.onerror = () => {
      if(worker!==this.worker || !this.active)return;
      const key = this.active?.key;
      clearTimeout(this.timer);
      this.active = null;
      this.restart();
      this.receive({ key, error: "자세 계산을 완료하지 못했습니다." });
      this.flush();
    };
  }
  request(job) {
    this.pending = {...job,jobId:++this.serial};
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
    if(this.options.timeoutMs){
      this.timer=setTimeout(()=>{
        const key=this.active?.key;if(!key)return;
        this.active=null;this.restart();
        this.receive({key,error:'자세 계산 시간이 초과되었습니다. 마지막 자세를 유지합니다.'});this.flush();
      },this.options.timeoutMs);
      this.timer.unref?.();
    }
  }
  restart(){
    if(this.options.createWorker){this.worker.terminate();this.attach(this.options.createWorker());}
  }
  cancel(){
    clearTimeout(this.timer);
    if(this.active)this.worker.postMessage({cancel:true,key:this.active.key});
    this.active=this.pending=null;
  }
  dispose() {
    clearTimeout(this.timer);
    this.worker.terminate();
    this.active = this.pending = null;
  }
}
