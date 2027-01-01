// Fork/join tasks, counted completers and accumulators run on one thread with the answers of JDK 25.
// The classes below are this program, javac -g:none --release 21:
//   import java.util.*;import java.util.concurrent.*;import java.util.concurrent.atomic.*;
//   public class FJ{
//    static StringBuilder out=new StringBuilder();
//    static void p(Object o){out.append(o).append('\n');}
//    static class Fib extends RecursiveTask<Integer>{int n;Fib(int n){this.n=n;}protected Integer compute(){if(n<2)return n;Fib a=new Fib(n-1);a.fork();return new Fib(n-2).compute()+a.join();}}
//    static class Chain extends RecursiveTask<Integer>{int n;Chain(int n){this.n=n;}protected Integer compute(){if(n==0)return 0;Chain c=new Chain(n-1);c.fork();return c.join()+1;}}
//    static class Fill extends RecursiveAction{int[] a;int f,t;Fill(int[] a,int f,int t){this.a=a;this.f=f;this.t=t;}protected void compute(){if(t-f<4){for(int i=f;i<t;i++)a[i]=i*i;}else{int m=(f+t)>>>1;invokeAll(new Fill(a,f,m),new Fill(a,m,t));}}}
//    static class Bad extends RecursiveTask<String>{protected String compute(){throw new IllegalStateException("bad");}}
//    static class CC extends CountedCompleter<Integer>{int f,t,r;boolean bad;CC l,x;CC(CC c,int f,int t,boolean bad){super(c);this.f=f;this.t=t;this.bad=bad;}
//     public void compute(){if(t-f>2){int m=(f+t)>>>1;setPendingCount(2);l=new CC(this,f,m,bad);x=new CC(this,m,t,bad);l.fork();x.fork();}else{if(bad)throw new ArithmeticException("cc");for(int i=f;i<t;i++)r+=i;}tryComplete();}
//     public void onCompletion(CountedCompleter<?> c){if(l!=null)r=l.r+x.r;}
//     public Integer getRawResult(){return r;}}
//    static class EC extends CountedCompleter<Void>{String n;boolean bad;EC(EC c,String n,boolean b){super(c);this.n=n;bad=b;}
//     public void compute(){if(bad)throw new ArithmeticException("x");setPendingCount(1);EC k=new EC(this,n+"k",true);try{k.invoke();}catch(ArithmeticException e){p("child threw");}p(isCompletedAbnormally());}
//     public boolean onExceptionalCompletion(Throwable e,CountedCompleter<?> c){p(n+" from "+((EC)c).n);return true;}}
//    static void t(Callable<?> c){try{p(c.call());}catch(Throwable e){p(e.getClass().getName()+": "+(e.getCause()==null?e.getMessage():e.getCause().getClass().getName()+": "+e.getCause().getMessage()));}}
//    public static String run(){
//     ForkJoinPool q=new ForkJoinPool(3);
//     t(()->q.invoke(new Fib(15)));t(()->new Chain(200).invoke());
//     int[] a=new int[20];q.invoke(new Fill(a,0,20));p(Arrays.toString(a));
//     t(()->new Bad().invoke());t(()->q.submit((Callable<String>)()->"call").get());
//     Bad b=new Bad();b.quietlyInvoke();p(b.isDone()+" "+b.isCompletedAbnormally()+" "+b.isCompletedNormally()+" "+b.isCancelled()+" "+(b.getException() instanceof IllegalStateException));
//     Fib c=new Fib(3);p(c.cancel(false)+" "+c.isCancelled()+" "+c.isDone());t(c::join);t(c::get);c.reinitialize();t(c::invoke);
//     Fib d=new Fib(1);d.complete(42);t(d::join);
//     Fib e=new Fib(1);e.completeExceptionally(new java.io.IOException("io"));t(e::join);
//     t(()->new CC(null,0,100,false).invoke());t(()->new CC(null,0,2,true).invoke());
//     t(()->new EC(null,"r",false).invoke());
//     t(()->ForkJoinTask.adapt(()->{},"res").invoke());t(()->ForkJoinTask.adapt(()->{throw new Exception("chk");}).invoke());
//     t(()->{List<Fib> l=List.of(new Fib(5),new Fib(6));ForkJoinTask.invokeAll(l);return l.get(0).join()+l.get(1).join();});
//     p(q.getParallelism()+" "+q.isShutdown()+" "+(ForkJoinTask.getPool()==null));
//     t(()->q.submit(()->ForkJoinTask.getPool()==q).get());t(()->new ForkJoinPool(0));
//     q.shutdown();t(()->q.invoke(new Fib(2)));
//     LongAccumulator m=new LongAccumulator(Long::max,Long.MIN_VALUE);m.accumulate(5);m.accumulate(-3);p(m+" "+m.intValue()+" "+m.getThenReset()+" "+m.get());
//     DoubleAccumulator s=new DoubleAccumulator(Double::sum,1);s.accumulate(2.5);s.accumulate(1e10);p(s+" "+s.intValue()+" "+s.longValue()+" "+s.floatValue());s.reset();p(s.get());
//     return out.toString();}
//    public static void main(String[] x){System.out.print(run());}}
import {strict as assert} from "node:assert";
import test from "node:test";
import {inflateSync} from "node:zlib";
import {jdk} from "./jdk_fixture.mjs";

const classes = [
    "eNqFUE1Lw0AQfZvWJo3RfmjrNxbx0HrJVbAUtFpsKQpWCh636RJS46Ykm+LP0osFBb37o8RJKXjIwYXZGfa9mTdvv3/ePwGc48CEhoyOrIUV5BiOJnzG7Vh5vu0E0onDUEhl3wmqIm8m7nn0yJBretJTLYZMvTHUYTAcLtp8Ll276/vC5f5AcSWunh0xVV4gDZjEHvGxCR1WorXGUKn3/9oGKvSke9YYmiigqKNkoYwN0ur0ji/4mEF3gqdprATDZr2RbmTItoNxCr0dTYSjCM0PPFdyFYdEOe3/77KZlmjRGONGROo6iJSOXQat02OwulKKsO3zKBIRuaRtUSMTGpKToaCfBS1GVYkyS15O5mCvC0I28bmEq0RPYPMD+kM5P8fqV0IpXhKnkhrxhvWXpUaVbg1b2F7kHewlQ4hWoHofxi/RVGkg",
    "eNqNU0tPE1EYPbcPppSpvEEpyEPAMogF8d2K4ghSRFEgGHDDMB3qQJkh01vExKVr926NCSsTSSgYSXTnwr/iP1Cjfvd2DDGyoMmdc+d8r3PP3H799fETgFHciyKAoIKQijAqGHpWjU0jWeR2Pmm6jln0PMvhSd0tOtzK6u76Rt7ilsdQkbYdm48waImpY5Wk+uYrEUGlgqiKKqgM4fHJbl1nYCu0MiJ4QkW1iDAu3mpV1KGeIbhsZIlbjBLXqKIJzQzVBYs/tJys7eTkIIZQItM3L1JOiZO0MMQSU3JAKpNZLM9uVdGG09Qqz6D4QcF3qOiU/JaoP6OiGz3UcMX11siQRN/RBxyn8KRrO3NGYS2l4CxDm8zLG04uOerZ/Om6xW1zbMu0NrjtOhH0MQRMM4pe9AuN5xgaffNkzSz36Di+T+dVJKUVntA0pOIChhmquPf8r6NkTEKc+BIuK7ii4iquMdQetsuQ/TnxqZRNI1+0psnlJvJo6r+MlJiQUpHGDQY1Z/EZ49mMVSjmuRB4VAGZo7tZUqCYJKYotMRmuWGu3Tc25ozlPL2rruMLpaMzVM7aOcfgRY9CA8e8MWlthMxgaPhHw/TyqmVykpA+Zpcj9I9QeeSBVeATboErmKDvMj5JmjOOY3l63igUrAJxuo4OsiZAf5QKWnRpIX7VPiZ9pEsqke6WxE6JYblawDBCuy7qIpgmrX8fTGstQdHaSohpjaESanZkHcNNDPv576DIua+0XUrahZINv8UjsRHEUuhFWgvvoUE7QGRBE3ScHjX7OFlCvEzG/coy2U67+B66HhO2C9zGkAi+RuwAvQt1iX1on0WftKx7g3ptYRcD8aUSBl4ytv37m7aHwR2p8hY9Ywj9wJOanwix72gmcpQsCkjpgwhK6aJR/AudWCD1EpMJRMfDPkGwFtymTQA6UXQFfQMaCBlhhMoGPuDie+FQzShl3PEzav2MMCm7LsPUrdxqDOMS7yJDGKW0CO0nEfkDPIkR2Q==",
    "eNqFUdtu00AQPRs7teNuL4E2XEqhlBYcF/AzalUJpYpwFKhEqyDe2Lrb4NSsK3udj+ErigQpAgnx3I9CzFp5QFCJlWZ2bjvnzM7lr28/ADxH6KEGy4HNUccMw/pIjEVY6iQN40zFZZ5LpcPXkqwiGctDUZwyzOwkKtG7DJbfHjTgouHA45gFZ3C7vY3Oe5EoBmYk8jCPBQeLHE1cY2hWAKlQwzBSWg5lzuCMRVrK/ROGlh+1+/9UbHuEsWQYLjPYVDIwgRscN3GLAidZTqQ2/enLv8l3Kd3LEmW4V51WOO5glR6OMkNzyf8Tcv9oJGO9bVjf41jDfRopUXpgGFYDR6bFA44NbBLzOPtwVmrKLPtXESeQTnZM6bkDLeLTl+LsUByl5DcOkqESuszJftb//6fvXNF8l9q7r2ShX2SFdvCYodbtMfBIKZl3UlEUsmCoV9ugSVzaNMBIaFGkLRL6UYo8JKtFWZP3gguwYOULnE8wxzaDTmv2yDM1YfAZzke41lfMnX+H+9b49vEFrve3Jmi9IXX7J+YnuGu/MyUV7KMKkvHFPeq4Ou3YpNswqgcTrJ9XgBZ80jW0EVT3Fp4YWlTmkv0U7m+xTpJb",
    "eNqlVV1T20YUPWsMEo4I2IXQtCVxWpLYgsb9blJRElChkJqQ1NQ07tMibbBiedcjrUnyT9pf0Je+ZKaBTDKT9jk/qu2V7BS3MCkz9VjaO7vnnnvv2burl388ewFgCd/nkMGQgayFYYwwXLzP93ilq4Ow4inpdaNISF1xVVdq4buq3QmFFhHDyEIgA73IYJeqJ3JxyvVRmBg1kLNwChbD8OrN2RWXgUmGQo8k5HK3UtNRIHedBH3awjgmGIZ2uE/AhoECw8whdCkKdLMtdOCtPPRERwdKmpgk5MMc8jiT1DTNMFU6yl6u54j/rIW38DbDeCz0bSF9WknzZsiW1sv1Akk0Y+EczjNMt3lLuFQf19sUlKxYc6ljhkvH0R+dSuJdSDJ6l0ooVdPinaOwRi+zWQsXcYl0DuSeagmGydIg5+bOfeFpx0SJ4ZTXDEK/qJuReJCDjTkD8xbexxWGzOpNEqPzLwn6zr1AH1j4EB8RIohf7ZW/tCNV1OZh+IikL5UbOXyCTw18ZuFzXGXIH1ItKxUKThto7PGwKzbvMZwpNQYz7SOcAhi+SLR0GK4eo9iJNKR9cZVPahge5drVIs2vzjBW09xrbfDOFt8JaXZayb87gof9wshmuD4Ye6sZqQeJh3PSJm4wjNaCXcl1N6I4y/+HbcFeTAmvnRA+EKquAt9ZJD3MWyLWayqmlp0gqXWsI97ZELqp/NjEGrUAa5mgLjBZ8V6k2kU2PoJqDhu4ZWAz2Y/bDLOHxL126+vda/dV7mkVUSv8OFhsH9gLtcalH4p4tqpUq9txXru7/3DcetQRx8B/OKZbj1K41KG1QAuSwVqXUkRuyONY0JHMrLgGtl7dZv+VrwHqoHOvh9JJ7IFRpEOToYsheegeQ/KjS4reQ/TQ8aZGXyDrHUJkaZyw5w7A7PknMOyZJxh7nHowfInFPrJDXonvsv0rxn7C2HPk7xbeOMDUb3Z2H28+h3nXpiXjGXEie4BidW4f723/jNGNwuWnKNv7qDzFx2Q9JsYyrtCJzpN1nTgnMZT/E+eRMWDSH8xAfpjWbtDdn0mjX0g+ADROJSHmf4eZRroGEF/2lzTZ5bRcl8rpWV9hJR1trNJ4mqxviPLr9L2OOzRXoDmT1r+ldw3fYRtn/wKEkq+D",
    "eNqFUdtu00AQPZtL7bjbkEAbLuVaGnDcgp9Rq0qoEOEoUKmtguCJjbuNnJp1Za/zQf2CIkGKQEJ97kchZq3wAFRipdmZPXM7O3Px89sPAM/hOyihbKHCUcUcw8pYTISf6yj2w0SFeZpKpf1dSVYWTeS+yI4Y5jYjFekthrLbGdRgo2bB4ZgHJ1+3t9qNhgxMkQQO6rhiocHRxFWGZlE+FmrkB0rLkUwZrImIc7lzyNByg07/n4gNhzosGn5LDBUKGRjgOscN3CTgMEmJUtudZf5NvUvuXhIpw7yotMxxG3eobZh8PM61ZFhyL+9axz2O+3jAYEdKDwzL4suBKfOQYxVt6j+m4gyLf9TYGY5lqDfIu50cUNLCnhbh0WtxvC+GMb1re9FICZ2nZD/r/3/km5fw26Ly9huZ6VdJpi2sM5S6PQYeKCXT7VhkmcyILu2C/mDTlgFGQkuiu0xC8yTkEVkt8hq/452BectfYH2CORUzqVnMe3qZmJfeZ1jVE8wb/RULp99hvzN25eAM1/prU7Te/oaqBpri1hR3CV85R52sDyapIPO4IMIajRfUpz3r0yRteFY9SjwtaJTh0l1CB16h1/DEkKUwm+ynsH8BUhOWmQ==",
    "eNqNUMtKw0AUPdPGJq2p2lrrIz5q7aKNYMGtRSiFYooPUCmILoxpxNiYSDMtCC79km5cCxZFwQ/wW/wCEfVO0J0LBy73nHPf8/r59AKgiqUEIojKkFQMIcZQODd7ZrnLHbds+Z7V7XRsj5d3bUKB07OrFnd8jyFWcTyHrzNEi6VmHAriMhIqhqEyyPVGoe64LgMzGSKHhoiPqBjFGEmnZKGSVjEeKjxBbELMz1Jx8dAwjFJTaFMqpjHDEHe8nt+2q6KlUdz8c8O632k3fMfbN4P22j9SSk0Gqea3bBpp+ReXXU4oucdNq71lXu6bJy5xZdsO+IYfcBk5uqTeYFANz7M7NdcMAjugFuJQ5GjZCH1nlIy+AOLRtaEfD72I0n1g0AjliEvkM/oDmL48gKzPDpDU5wZI3YVVEmYR+8m+IiTqj/R7pMiSLbmPvAAVTUh9pMnJmqad7dwwdvv1dotVERbBY+m68gzlQGQITXtA5peH1cQfMSmmMsyF+0sfSLN3ZCMrNHY+XH4Bi+QTlKIQzkP5BhAwcnc=",
    "eNq1WHl4XFUV/53MJG8yuW2nk3RJS6FAgUlCKRRoIWml6aSxSdM20Jo4rQIvk9dkmlnCmzdtw66sLizKDi64UXdZdBImKCAoqCyCC+AKVnD9XD4VFYV6zntvJjPJJO0/TnKXc+859557tnve/e5buW8AaKXX/KiAR4NXoRJVhMBufY++Iq4nB1Zs7dttRC1C1ZpYMma9jeAJNfRUw4dqDX6FGihCRXsnj6cyjFbfNUG6zTJjyYH1mVi83zBb/JiNORoCCnMRJCyYBo930oeHjWQ/YXmoazIfLQ0zrl8ni88jHBEKT49YgwVYqKFeYREWE5bYeBkrFl8RTSWjGdM0ktaKsB6P631xg+CNcpdQF2qYyo2f5bBE4UgcRaBhwrxyHPdoOJpQOzGxfdBM7ZXFRerHKizDcQTfgGGF43o6zaglW9mDvNMJCGloUGhEE2HOpHmCxvRb9IQxmVPn7Ey/FMsVTsIKdys9k2bcBSW4BcZs9FMUVspefkbfbKTT+oARZGs5TeF0rGLShD5khFliutUbswa5l7b0pMWsnBGauv/UkTJMajiDcHRZfbSnzKHOVCzZnUrF/ViNZrHUFtZOqKOhJwjCWlEnm2ebu/lMC+T3nk7ptl7XKbRiPeuVrfqY0CEIhIcKtAkPG/gIoUNtoOHtrLL2zmXtsTifpx0dch72Ii20s6ODjyRn7FLYjC3sELHkntQQa2v1Ic62XU8PtZQ1026creEchW3Ynvdue5FW09RHWGU+K+XogDCfOSijmyA8aAvCi7Ua3sk8Me/r9X4/euGRaqfCuyRyzLogEzOs+EiHzbLMnKtwHs6XU6TbUknDDiA7ZKJPISoT82LpcCoxHDcso7+1L5kyEyylEcEwFHYJRm0Rxpai+UGFmMzX8LyejBrxuGFzNKQQF0NXbLkb9kWNYSuWSmpIEo6aOFcHYw/o8W2WbhkFpCBrYVgM/AIOZaEd8itrp2lHAu2xPj9MNEu1R2Ev9vF41GZFTHOHHNTEoFTnBlGFi2XpS8Ttyi/sx2W4XMN7FN6LKwhzJxTlaJK3nW0aLGLT2JJKbslIYDr+EFHSHQpCw1Vin1cTGkJdDvOHdIQgO8JVwv77FN4v+lWmIfdATI/HLuRwUC2z1+F6DTco3IgP5Xl2JJy0jAGJ6NoePZ4xtu4S4yqxLRejRXa4SeFmiaO+qKtqDbfmw2YstaJja0FJPtzOd04s5cctuFP85q5JkTcfYXpk3Y8qfAwfZ4z8uoV1xIwIC0NlI6B4tF8svkYqJdUsqWZLNQdt4qD7FT6Lz7FO2M66dZPXM+KxdMI28Q5B+ILCF8VA/bH0tsGM1Z/am/Tjy/iKhnsV7sP9h4p24tBOaJewRThuusBSEt3E0r4qlvY1sbSOspYWRABrg3xb2gd5UCEn2vWlXS6DCIqjf53QVHY/3UolYtEVXankQGs0mklk4jxiBlGLhxUewaPsk3yLx0da04IiFlfM+K5MMioKsOnXx5K6ObJ12DBlCfatx1igE/wKSuXlcH5+PIQnRONPMmOhw1yxs6Gn0qWvlAWeUngaz7BS9DzncsuHBO2g83vTj+fxAw0/FJv+UUk6lI+Sxx9WbtIi+72g8KJYiS+WtHrEEWTwJwo/xc+cELV90EieY6QNyzacTpn+hcIvZdrD00HU4RVR569sz52yR0dnZ9kY9WvOoGZSXlsqw4Zeor55eE3hN/gtx3FXfQ6SSLusAp3pSQL34wB+L1r6w0QOdxhkbQ09Veu8eUUfwJ9FT38R1cjM+oq7z1vqzrwg1T8UXhcRVcdZ5a5cD+BfCv/GG6zcXfGU7ojblmq7SPG/IsU3p5Nie1n9HcBBznDFOSpN0RGPUAVrhzz2um1+qqQqjTQ2FfKVmEpedPOY/67Jw5Kukl8u5KZqUjRLo9mcTNOcUmMbSVsGh5N5Xfko2M1cWcyboSckSaG5ioKSo3nMTNJPdTRPo/mKFkhErC1Dw4cYFiiI+VjLjk+LFC2mI/jSSmf6EjFr+vRpItM5jBSEYxwdKRa82E9L6WiNjhHpHFtyOaznSGXoSbkSSuKTO95SQ8fR8RqdoChEDfmIYO/aFUszoxUpvk5WlfHCaf2yQGzz16ToRFrO5uMkV61ylZ5UfPhwisO5ba4lCxQNC4srxBROFiV3lE28TFqp6FT5zvDuZvHIZflCkD9A2oSH1YrOEOlX6v36sCUjzZLyLdZoTckHw8TNR/IBFh0c8lML7gxiIbWyAdB6kWLx9udkkklbWz5qE+Mw0rJ4u2zHeeemUDnUmeU2nao16mD+OZvYEPbRJs6WTT9tpM3s/cSZ6xI70dgQLpP+7+DbmTGbNTrbWSAc9lM3bRNKzlFn2ZThcEtHh43ZTc1B1KPNh0Wc4QnZDo6ogjKos1gpwkkYRahZvgLZM73hVD+73izO7qJDm/Xh7c63XPW22EBStzKmIXfpzJa+pvFt8u1GUba1nXxIb4I3stPjcpkG7xXXE339+jL2xGWnrDp0sl78IVIsdY5dBX2nJy17+iT41EnwaRMfX4e9bd7hJi21chJ88iT4FL67iuAzSsEzS8HVpeCqUvD0UvDUUvC0UnBlKTiJDebStyYad58qarYYaf50TfQZJksywCe10papD282rMFUf9pHl7JaqXkpBbB4ThW9RyLqexWN0ABDVwp0laJ99tw1Al2raK8NvV+gDyjK0ICPrmO74jDn/PnoBjZnuzunkj4kbreSO0u4nMmEtwjhrYose5nbBbpDUdqG7hLoI4pMG/qYQB9XNGxDnxDok4qSNvRpgT6jKGFD+wX6rKLdNtufF+gLimL23JcE+rKiXTQQoHuZsxAnC508cb8f36QHFH1VRj0JfZ+PspxpuqcI0JjgtrU1tDFuTu64cUUPyagnnUnw2Ddk4YcVDVE8QI9K/CtnU4z4mCA+riiFxQFU8cATMvCkogts6LsCfU/RHjQF0MQDz/jpWfq+Rs/xXU3PE5ZNrOpEatfnnJeHdj3KqQNn8bcXxzQX0VHzRj3ZHzfSy7pSqaHMcMuMTxMlhNtHho0y6DtnTvzcJSSKbItZhojgh376Ef1YoxcUvUgv8WvCFOwu24J5W31X/kA1iWLoqf//8Q5/0tlyZtqZRMIu25FMGqb9cmWwZ3rlFYRNix8UuObvUg65G8JchbmqtCO8Rpz9HndYMtCIM98jZ0bljMdBxtH8hVvBeSUHDnnM5N4C7vMrKIjOZWguQySfDo2joPvs5NQnD37u9CImlunZ90NrzGJWwJ9FbW8ejx+QUGHjXcPPJ7JNa+ODmE8YwxH7sbqrKYtjsjiemxOfgJ+bk/ejXqCJcR7L4VTArpjsPnu7auZ0KbNwHvdPhLdLw9KDnL1XaFigyYSG54thbp/n/zfYwc9nigrSOWRx4ugcomITn9bHLcaxOlI1ijM3NeawRrY7K4ew3QbqHvJ3NY6jPdLkCdSNYmMWm3qbxrCVWcrhHTYOE/XYnXH0RkYR2czM7+Dybi46l34uA1x2P4pEDin7OOMwZUdry3JPFpnlWYxwuTCHi+zZ5ZExXNqbw5X2snnoGgfK4tr8yAfcbc2Il9dq9tZ7A41j+GAWH673lixRQKmsrxzHLZHgbaO4I4uP1FeWoOVwt9t+wm0/6bafcttPu+1nnJNncQ+Xz4/hS09A8+6H15PDA/YRWChZF3c0jzvGg+MuPw9FcuBH+Do8PopvN1fVV9XhO1l8T9pn7XYMz9VXZfFjqV6S6uc5vOzK7gATvwrMGcXvmrV6rQ5/zOJP0v7VboVUy+JvUv1dqn/m8B+bVIC3uCIO6V6G2XqzVH2v+IFtU2ei4iB1okrDao36NPRqMJ1/Nh46yBjlpjxEchf2k+F6x3zXO/z3U80YBbJUa3tGwC8XkusZ9fymKDizGkU5lawcNi3hBDTIFU9SCxPwfeYSzGNXkl+1WKuHrXUq8u7C6gX/bGzM0UIgS/VZWjKVgu8xl+IElyLAymy8x9XmGB01IZxKVNSsoxLyRIG7s93jbJDT+Pg00gbExMdo2abGMWrsbfQ8SCdV8DOJmaVTHsF1WTqt0Ttl6Hw24Kl8JgsbLbS3AVSOTmed0qoslZFEqoC/wBVbzTi1RGpp7Sid9fAU9OEC+mI7XLFt5WgdUEvhMdpQdocLCqFylvvKQnklm4XVjoDzBBMYp40RqqVOzyh1ZWnr1OXSRRxUORyMU3eEPJXeUTonS++YSmIVbVOV30ZIAv2e6WgyRfZX4dpfjnqmNxBOUFyCgCt4by31TsXbWyTwClfgTjjM0junou8roC9y9TN7nCKRuXhylHZm6V1TKUaKbNvr2rZtY3PKug6nVxcWNFTE0uzIKL37AWjOVeWhi2QhfubYSN38gt7OH1QmXcxjr2MRPc3kl9APGOsyupyL07ui0Lu60HsfF8H+oF1f747eWJj/cKF3U6F3c6F3W6F3Z6H30ULv7kLvU4XePYXe5wq9L7q9r9B9XISPr9nwKD3IxcH5Oj3i9r7pYn+Lvs3FGfsOPUU/4bM385t5Owvwp3w79nL7M25Nbn/OZSOXX3Dp5vJLLhEuL3N5hQ7Qq6j/H8qQZT4="];
const want = [
    "610",
    "200",
    "[0, 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 289, 324, 361]",
    "java.lang.IllegalStateException: bad",
    "call",
    "true true false false true",
    "true true true",
    "java.util.concurrent.CancellationException: null",
    "java.util.concurrent.CancellationException: null",
    "2",
    "42",
    "java.lang.RuntimeException: java.io.IOException: io",
    "4950",
    "java.lang.ArithmeticException: cc",
    "rk from rk",
    "r from rk",
    "child threw",
    "true",
    "java.lang.ArithmeticException: x",
    "res",
    "java.lang.RuntimeException: java.lang.Exception: chk",
    "13",
    "3 false true",
    "true",
    "java.lang.IllegalArgumentException: null",
    "java.util.concurrent.RejectedExecutionException: null",
    "5 5 5 -9223372036854775808",
    "1.00000000035E10 2147483647 10000000003 1.0E10",
    "1.0"];

test("fork/join answers as JDK 25", () => {
    const {rt, ctx} = jdk();
    for (const c of classes) rt.defineClass(ctx.EaglerJvmTranslator.parseClass(ctx.Uint8Array.from(inflateSync(Buffer.from(c, "base64")))));
    assert.deepEqual(rt.asJsString(rt.invokeStatic("FJ", "run", "()Ljava/lang/String;", [])).trim().split("\n"), want);
});
