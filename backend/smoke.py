from fastapi.testclient import TestClient
from app.main import app
import os
os.environ['DEMO']='true'
c=TestClient(app,headers={'X-FinTrack':'1'})
for path in ['auth/demo','dashboard','notifications','predictions','config']:
 r=c.request('POST' if path=='auth/demo' else 'GET','/api/v1/'+path)
 print(path,r.status_code,len(r.content))
 assert r.status_code==200