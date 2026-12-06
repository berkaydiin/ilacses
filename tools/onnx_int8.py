"""ONNX modelinin ağırlıklarını kanal başına ölçekle 8 bit tam sayıya sıkıştırır; hesap 32 bit kalır."""
import numpy as np


def agirlik_int8(src, dst, min_boy=4096):
    import onnx
    from onnx import numpy_helper, helper
    m = onnx.load(str(src)); g = m.graph; inits, dq = [], []
    for init in g.initializer:
        a = numpy_helper.to_array(init)
        if a.dtype != np.float32 or a.size < min_boy: inits.append(init); continue
        flat = a.reshape(a.shape[0], -1)
        sc = np.abs(flat).max(1) / 127.0; sc[sc == 0] = 1e-8
        q = np.clip(np.round(flat / sc[:, None]), -127, 127).astype(np.int8).reshape(a.shape)
        n = init.name
        inits += [numpy_helper.from_array(q, n + '_q'), numpy_helper.from_array(sc.astype(np.float32), n + '_s'),
                  numpy_helper.from_array(np.zeros(len(sc), np.int8), n + '_z')]
        dq.append(helper.make_node('DequantizeLinear', [n + '_q', n + '_s', n + '_z'], [n], axis=0, name=n + '_dq'))
    del g.initializer[:]; g.initializer.extend(inits)
    nodes = list(g.node); del g.node[:]; g.node.extend(dq + nodes)
    onnx.save(m, str(dst))
