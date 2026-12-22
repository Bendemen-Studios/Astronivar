import React,{Component,type ErrorInfo,type ReactNode} from 'react';
type Props={children:ReactNode;lang?:'nl'|'en';section:string;onBack?:()=>void;onRetry?:()=>void;fullPage?:boolean};
type State={failed:boolean;attempt:number};
export function RenderFallback({lang='en',section,onBack,onRetry,fullPage=false}:Omit<Props,'children'>){
 const nl=lang==='nl';
 return <section className={'panel render-fallback'+(fullPage?' render-fallback-full':'')} role="alert">
  <h2>{nl?'Deze pagina kon niet worden geladen':'This page could not be loaded'}</h2>
  <p>{nl?'Er is een onverwachte weergavefout opgetreden. Je campagnegegevens zijn niet gewijzigd.':'An unexpected display error occurred. Your campaign data has not been changed.'}</p>
  <p className="muted">{section}</p>
  <div className="button-group"><button className="primary" onClick={onRetry}>{nl?'Opnieuw proberen':'Try again'}</button>{onBack&&<button className="outline" onClick={onBack}>{nl?'Naar overzicht':'Back to overview'}</button>}</div>
 </section>;
}
export class RenderBoundary extends Component<Props,State>{
 state:State={failed:false,attempt:0};
 static getDerivedStateFromError():Partial<State>{return {failed:true};}
 componentDidCatch(error:Error,info:ErrorInfo){console.error('[Astronivar] Render failed in '+this.props.section,error,info.componentStack);}
 retry=()=>{this.props.onRetry?.();this.setState(s=>({failed:false,attempt:s.attempt+1}));};
 render(){
  if(this.state.failed)return <RenderFallback {...this.props} onRetry={this.retry}/>;
  return <div key={this.state.attempt} className="render-boundary">{this.props.children}</div>;
 }
}
