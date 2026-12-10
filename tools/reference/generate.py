"""CI-only numerical oracle. Never shipped to Pages or run as a server."""
import json
import math
import random
import sys
from pathlib import Path
import numpy as np
import pooltool as pt
from pooltool.objects.cue.datatypes import CueSpecs
from pooltool.objects.table.specs import BilliardTableSpecs
from pooltool.physics.engine import PhysicsEngine
from pooltool.physics.resolve.resolver import default_resolver
from pooltool.physics.resolve.stick_ball.instantaneous_point import InstantaneousPoint
from pooltool.physics.resolve.ball_ball.frictional_inelastic import FrictionalInelastic
from pooltool.physics.resolve.ball_cushion.han_2005.model import Han2005Linear, han2005
from pooltool.physics.evolve import evolve_ball_motion

root=Path(__file__).resolve().parents[2]
profile=json.loads((root/'assets/physics-profile.json').read_text(encoding='utf-8-sig'))
rng=random.Random(8121)
p=profile['ball'];r=p['radius'];m=p['mass']

def ball(identifier='white',position=None,velocity=None,spin=None,state=2):
    b=pt.Ball.create(identifier,xy=(0,0),R=r,m=m,u_s=p['slidingFriction'],u_r=p['rollingFriction'],
        u_sp_proportionality=p['spinFrictionFactor'],e_b=p['ballRestitution'],e_c=p['cushionRestitution'],f_c=p['cushionFriction'])
    b.state.rvw[:]=np.array([position or [0,0,r],velocity or [0,0,0],spin or [0,0,0]],dtype=np.float64)
    b.state.s=state
    return b

def body(b):return {'id':b.id,'p':b.state.rvw[0].tolist(),'v':b.state.rvw[1].tolist(),'w':b.state.rvw[2].tolist(),'r':r,'m':m,'state':int(b.state.s)}
def cue(data):
    spec=profile['cue'];c=pt.Cue.default();c.cue_ball_id='white'
    c.specs=CueSpecs(M=spec['mass'],length=spec['length'],end_mass=spec['endMass'],tip_radius=spec['tipCurvatureRadius'],shaft_radius_at_tip=spec['shaftRadius'],shaft_radius_at_butt=spec['buttRadius'])
    c.V0=data['speed'];c.a=data['tipOffset']['x'];c.b=data['tipOffset']['y'];c.theta=data['elevation']
    c.phi=math.degrees(math.atan2(data['direction']['x'],data['direction']['z']))%360
    return c

cases=[]
for i in range(30):
    angle=rng.uniform(-math.pi,math.pi);tip_angle=rng.uniform(-math.pi,math.pi);offset=rng.uniform(0,.65)
    data={'speed':rng.uniform(.25,5),'tipOffset':{'x':offset*math.cos(tip_angle),'y':offset*math.sin(tip_angle)},'elevation':rng.uniform(0,80),'direction':{'x':math.sin(angle),'z':math.cos(angle)}}
    b=ball();initial=body(b);_,b=InstantaneousPoint().resolve(cue(data),b)
    cases.append({'kind':'cue','input':initial,'cue':data,'expected':body(b)})
    b=ball(velocity=[rng.uniform(-2,2),rng.uniform(-2,2),0],spin=[rng.uniform(-80,80) for _ in range(3)])
    initial=body(b);dt=rng.uniform(.001,2)
    rvw,state=evolve_ball_motion(2,b.state.rvw,r,m,p['slidingFriction'],p['spinFrictionFactor']*r,p['rollingFriction'],9.81,dt)
    b.state.rvw=rvw;b.state.s=state
    cases.append({'kind':'evolve','input':initial,'dt':dt,'expected':body(b)})
    theta=rng.uniform(-math.pi,math.pi)
    one=ball(velocity=[rng.uniform(-2,2),rng.uniform(-2,2),0],spin=[rng.uniform(-80,80) for _ in range(3)])
    two=ball('red',[2*r*math.cos(theta),2*r*math.sin(theta),r],velocity=[rng.uniform(-2,2),rng.uniform(-2,2),0],spin=[rng.uniform(-80,80) for _ in range(3)])
    # Compare the impulse kernel itself. resolve() also applies a simulator-only
    # positional spacer, which would change the kernel's input contact normal.
    initial=[body(one),body(two)];one,two=FrictionalInelastic().solve(one,two)
    cases.append({'kind':'ball','input':initial,'expected':[body(one),body(two)]})
    b=ball(velocity=[rng.uniform(.1,3),rng.uniform(-2,2),0],spin=[rng.uniform(-80,80) for _ in range(3)])
    initial=body(b);b.state.rvw=han2005(b.state.rvw,np.array([1.,0.,0.]),r,m,profile['table']['cushionHeight'],p['cushionRestitution'],p['cushionFriction'])
    cases.append({'kind':'cushion','input':initial,'normal':[1,0,0],'expected':body(b)})

shots=[]
for name,tip,positions,direction,elevation in [
    ('straight',[0,0],[('white',0,-.35)],[0,1],0),
    # Larger 65.5mm balls on the smaller bed also trigger the reference's
    # collinear re-contact spacer in centre/follow shots. Keep full-shot
    # comparisons noncollinear; exact head-on is retained below through 0.5s
    # and in the engine's full position-continuity regression.
    ('near-headon',[0,0],[('white',0,-.35),('red',.015,.08)],[0,1],0),
    # A slight cut avoids pooltool 0.6.0's degenerate collinear re-contact
    # positioning path. The exact head-on draw is tested for continuous motion
    # independently in tests/physics.test.mjs, rather than copying that spacer.
    ('draw-cut',[0,-.55],[('white',0,-.10),('red',.015,.14)],[0,1],0),
    ('follow-cut',[0,.55],[('white',0,-.10),('red',.015,.14)],[0,1],0),
    ('left',[-.45,0],[('white',0,.25)],[0,1],0),
    ('right',[.45,0],[('white',0,.25)],[0,1],0),
    ('three-balls',[.25,-.25],[('white',-.72,-.18),('red',.32,.12),('yellow',.82,-.28)],[1.04,.30],3),
    ('oblique',[.3,.2],[('white',-.2,-.2),('red',.3,.1)],[.63,.77],8),
    # High-angle planar projections remain an independent pooltool 0.6 oracle.
    # Flight/slate extension is separately tested analytically; these are 2D.
    ('swerve-planar',[.4,-.2],[('white',0,-.35)],[0,1],10),
    ('masse-left-planar',[-.4,-.2],[('white',0,-.35)],[0,1],70),
    ('masse-right-planar',[.4,-.2],[('white',0,-.35)],[0,1],70),
    ('masse-steep-planar',[.4,-.2],[('white',0,-.35)],[0,1],80),
]:
    data={'speed':2.1,'tipOffset':{'x':-tip[0],'y':tip[1]},'elevation':elevation,'direction':{'x':direction[0],'z':direction[1]}}
    table=pt.Table.from_table_specs(BilliardTableSpecs(l=profile['table']['length'],w=profile['table']['width'],height=profile['table']['height'],cushion_height=profile['table']['cushionHeight']))
    balls={identifier:ball(identifier,[z+profile['table']['width']/2,x+profile['table']['length']/2,r],state=0) for identifier,x,z in positions}
    resolver=default_resolver();resolver.ball_linear_cushion=Han2005Linear()
    result=pt.simulate(pt.System(cue=cue(data),table=table,balls=balls),engine=PhysicsEngine(resolver=resolver),continuous=False,inplace=False)
    request={'shotId':name,'profileId':profile['id'],'cueBallId':'white','cue':data,'balls':[{'ballId':identifier,'position':{'x':x,'y':r,'z':z},'radius':r,'mass':m} for identifier,x,z in positions]}
    expected=[{'id':b.id,'x':float(b.state.rvw[0,1]-profile['table']['length']/2),'z':float(b.state.rvw[0,0]-profile['table']['width']/2)} for b in result.balls.values()]
    histories={b.id:[{'t':float(state.t),'p':state.rvw[0].tolist(),'v':state.rvw[1].tolist(),'w':state.rvw[2].tolist(),'state':int(state.s)} for state in b.history] for b in result.balls.values()}
    for history in histories.values():
        for before, after in zip(history, history[1:]):
            if before['t'] == after['t'] and np.linalg.norm(np.array(before['p'])-after['p']) > .0001:
                raise AssertionError(f'{name}: reference positioning is discontinuous')
    shots.append({'name':name,'request':request,'expected':expected,'duration':result.t,'histories':histories})

# Independently check the exact head-on draw through its initial impact and first
# cushion, before the reference library's collinear re-contact positioning path.
data={'speed':2.1,'tipOffset':{'x':0,'y':-.55},'elevation':0,'direction':{'x':0,'z':1}}
positions=[('white',0,-.1),('red',0,.14)]
balls={identifier:ball(identifier,[z+profile['table']['width']/2,x+profile['table']['length']/2,r],state=0) for identifier,x,z in positions}
resolver=default_resolver();resolver.ball_linear_cushion=Han2005Linear()
result=pt.simulate(pt.System(cue=cue(data),table=table,balls=balls),engine=PhysicsEngine(resolver=resolver),t_final=.5,inplace=False)
segment_request={'shotId':'headon-draw-initial','profileId':profile['id'],'cueBallId':'white','cue':data,'balls':[{'ballId':identifier,'position':{'x':x,'y':r,'z':z},'radius':r,'mass':m} for identifier,x,z in positions]}
# pooltool's t_final stops at the next discrete event, not necessarily exactly
# at the requested time. Read the continuous sample at 0.5 s, not final state.
pt.continuize(result,dt=.01,inplace=True)
segment_expected=[]
for b in result.balls.values():
    rvws,states,times=b.history_cts.vectorize()
    index=int(np.argmin(np.abs(times-.5)))
    assert abs(times[index]-.5)<1e-8
    state=rvws[index]
    segment_expected.append({'id':b.id,'x':float(state[0,1]-profile['table']['length']/2),'z':float(state[0,0]-profile['table']['width']/2),'vx':float(state[1,1]),'vz':float(state[1,0]),'wx':float(state[2,1]),'wy':float(state[2,2]),'wz':float(state[2,0])})
segments=[{'request':segment_request,'time':.5,'expected':segment_expected}]
output=Path(sys.argv[1]);output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps({'cases':cases,'shots':shots,'segments':segments}),encoding='utf-8')
print(f'Generated {len(cases)} kernel comparisons and {len(shots)} complete shot references')
