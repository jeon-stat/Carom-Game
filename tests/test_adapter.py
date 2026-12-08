"""Adapter contract tests. These do not substitute for engine integration tests."""
import copy
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import numpy as np
from backend.physics_server import pooltool_adapter as adapter


def request():
    p=adapter.PROFILE
    return {'cueBallId':'white','cue':{'direction':{'x':0,'z':1},'speed':2,'tipOffset':{'x':0,'y':0},'elevation':0},
            'table':p['table'],'sampleDeltaTime':.01,'maxSimulationTime':60,
            'balls':[{'ballId':'white','position':{'x':0,'y':p['ball']['radius'],'z':0},**p['ball']}]}


def fake_ball():
    r=adapter.PROFILE['ball']['radius']
    positions=[[.71,1.42,r],[.71,1.62,r],[.71,1.72,r]]
    rvw=np.zeros((3,3,3)); rvw[:,0,:]=positions
    states=[SimpleNamespace(t=t,s=0,rvw=state) for t,state in zip([0,.01,.02],rvw)]
    class History(list):
        @property
        def empty(self): return not self
        def vectorize(self): return rvw,np.array([0,0,0]),np.array([0,.01,.02])
    return SimpleNamespace(id='white',history_cts=History(states),history=History(states),
                           params=SimpleNamespace(R=r,m=.21),state=SimpleNamespace(s=0))


class AdapterTests(unittest.TestCase):
    def test_position_roundtrip_on_nonsquare_table(self):
        req=request()
        for position in [{'x':0,'y':.03075,'z':0},{'x':-.83,'y':.03,'z':.21}]:
            result=adapter._position_to_unity(adapter._position_from_unity(position,req),req)
            for axis in position:self.assertAlmostEqual(result[axis],position[axis])

    def test_export_uses_its_own_request(self):
        ball=fake_ball()
        a=adapter._trajectory_from_ball(ball,request())
        b_request=request();b_request['table']={**b_request['table'],'length':2.36}
        b=adapter._trajectory_from_ball(ball,b_request)
        self.assertAlmostEqual(a['samples'][0]['position']['x'],0)
        self.assertAlmostEqual(b['samples'][0]['position']['x'],.24)

    def test_exact_event_position_is_retained(self):
        ball=fake_ball();rvw=np.zeros((3,3));rvw[0]=[.71,1.65,.03075]
        ball.history.insert(2,SimpleNamespace(t=.015,s=0,rvw=rvw))
        result=adapter._trajectory_from_ball(ball,request())
        event=next(sample for sample in result['samples'] if sample['t']==.015)
        self.assertAlmostEqual(event['position']['x'],.23)

    def test_final_position_equals_final_frame(self):
        ball=fake_ball()
        engine_module=SimpleNamespace(PhysicsEngine=lambda **kwargs:None)
        resolver_module=SimpleNamespace(default_resolver=lambda:None)
        pt=SimpleNamespace(simulate=lambda *args,**kwargs:SimpleNamespace(t=.02,balls={'white':ball}))
        with patch.object(adapter,'load_pooltool',return_value=pt),patch.object(adapter,'build_system_from_request'),patch.dict(sys.modules,{'pooltool.physics.engine':engine_module,'pooltool.physics.resolve.resolver':resolver_module}):
            result=adapter.simulate_request(request())
        for axis in ('x','y','z'):self.assertEqual(result['frames'][-1]['balls'][0][axis],result['finalBalls'][0][axis])

    def test_valid_center_shot(self):adapter.validate_request(request())

    def test_reject_nonfinite_speed(self):
        for speed in [float('nan'),float('inf'),-1,6]:
            req=request();req['cue']['speed']=speed
            with self.subTest(speed=speed),self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_extreme_diagonal_tip(self):
        req=request();req['cue']['tipOffset']={'x':.6,'y':.6}
        with self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_outside_ball(self):
        req=request();req['balls'][0]['position']['x']=2
        with self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_overlapping_balls(self):
        req=request();req['balls'].append({**copy.deepcopy(req['balls'][0]),'ballId':'red'})
        with self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_duplicate_identifiers(self):
        req=request();other=copy.deepcopy(req['balls'][0]);other['position']['x']=.5;req['balls'].append(other)
        with self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_shooting_a_moving_ball(self):
        req=request();req['balls'][0]['velocity']={'x':1}
        with self.assertRaises(ValueError):adapter.validate_request(req)

    def test_reject_partial_trajectory_instead_of_forcing_stop(self):
        ball=fake_ball();ball.state.s=3
        pt=SimpleNamespace(simulate=lambda *args,**kwargs:SimpleNamespace(t=.02,balls={'white':ball}))
        with patch.object(adapter,'load_pooltool',return_value=pt),patch.object(adapter,'build_system_from_request'),patch.dict(sys.modules,{'pooltool.physics.engine':SimpleNamespace(PhysicsEngine=lambda **kwargs:None),'pooltool.physics.resolve.resolver':SimpleNamespace(default_resolver=lambda:None)}):
            with self.assertRaisesRegex(RuntimeError,'before every ball stopped'):adapter.simulate_request(request())

if __name__=='__main__':unittest.main()
