# CI and local tests only: # local stand-in for the two public trivia sites (the sandbox has no internet): random questions from a fixed pool
import json, random, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
CATS=['general_knowledge','science','film_and_tv','music','geography','history']
SYL=['ka','lo','mi','ru','ten','vash','pel','dor','qui','zan','bri','mok','sul','fen','gar','hix','jop','nel','wum','yat','ost','ur','bel','cri','dax']
def W(r): return ''.join(r.choice(SYL) for _ in range(3))
POOL=[{'category':CATS[k%6],'id':f'm{k}','question':{'text':(lambda r: f'Which {W(r)} {W(r)} sits beside the {W(r)} of {W(r)} {W(r)}?')(random.Random(k))},
       'correctAnswer':(lambda r: W(r))(random.Random(k*3+1)),'incorrectAnswers':[(lambda r: W(r))(random.Random(k*3+2)),(lambda r: W(r))(random.Random(k*3+3)),(lambda r: W(r))(random.Random(k*3+5))],'difficulty':['easy','medium','hard'][k%3],'regions':['IN'] if k%2 else [],'isNiche':False} for k in range(500)]
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        u=urllib.parse.urlparse(self.path)
        if u.path=='/v2/questions': body=random.sample(POOL,50)
        elif u.path=='/api.php': body={'response_code':0,'results':[{'type':'boolean','difficulty':'easy','category':'Science%3A%20Nature','question':urllib.parse.quote(f'Mock fact {random.randint(0,10**6)} is true.'),'correct_answer':random.choice(['True','False']),'incorrect_answers':['False']} for _ in range(20)]}
        else: self.send_response(404); self.end_headers(); return
        b=json.dumps(body).encode(); self.send_response(200); self.send_header('content-type','application/json'); self.send_header('content-length',str(len(b))); self.end_headers(); self.wfile.write(b)
HTTPServer(('127.0.0.1',8899),H).serve_forever()
