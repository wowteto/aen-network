// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {AENNotary} from "../src/AENNotary.sol";
import {TestBase} from "./TestBase.sol";

contract AENNotaryTest is TestBase {
    AENNotary internal notary;
    address internal relayer = address(0xBEEF);

    function setUp() public {
        notary = new AENNotary(relayer);
    }

    function testAnchorsMonotonicBlocks() public {
        bytes32 root1 = keccak256("events-1");
        bytes32 block1 = keccak256("block-1");
        vm.prank(relayer);
        notary.anchor(1, root1, bytes32(0), block1, 3, keccak256("digest-1"));

        assertEq(notary.latestHeight(), 1);
        assertEq(notary.latestHash(), block1);

        bytes32 root2 = keccak256("events-2");
        bytes32 block2 = keccak256("block-2");
        vm.prank(relayer);
        notary.anchor(2, root2, block1, block2, 2, keccak256("digest-2"));
        assertEq(notary.latestHeight(), 2);
        assertEq(notary.latestHash(), block2);
    }

    function testOnlyRelayerCanAnchor() public {
        vm.expectRevert();
        notary.anchor(1, keccak256("root"), bytes32(0), keccak256("block"), 1, keccak256("digest"));
    }

    function testRejectsSkippedHeight() public {
        vm.prank(relayer);
        notary.anchor(1, keccak256("root"), bytes32(0), keccak256("block"), 1, keccak256("digest"));
        bytes32 latest = notary.latestHash();
        vm.prank(relayer);
        vm.expectRevert();
        notary.anchor(3, keccak256("root3"), latest, keccak256("block3"), 1, keccak256("digest3"));
    }

    function testRejectsBrokenPrevHash() public {
        vm.prank(relayer);
        notary.anchor(1, keccak256("root"), bytes32(0), keccak256("block"), 1, keccak256("digest"));
        vm.prank(relayer);
        vm.expectRevert();
        notary.anchor(2, keccak256("root2"), keccak256("wrong-prev"), keccak256("block2"), 1, keccak256("digest2"));
    }

    function testVerifiesMerkleProof() public {
        bytes32 leafA = sha256(abi.encodePacked(bytes1(0x00), bytes32(uint256(1))));
        bytes32 leafB = sha256(abi.encodePacked(bytes1(0x00), bytes32(uint256(2))));
        bytes32 leafC = sha256(abi.encodePacked(bytes1(0x00), bytes32(uint256(3))));
        bytes32 nodeAB = sha256(abi.encodePacked(bytes1(0x01), leafA, leafB));
        bytes32 nodeCC = sha256(abi.encodePacked(bytes1(0x01), leafC, leafC));
        bytes32 root = sha256(abi.encodePacked(bytes1(0x01), nodeAB, nodeCC));

        bytes32[] memory proof = new bytes32[](2);
        proof[0] = leafB;
        proof[1] = nodeCC;
        assertTrue(notary.verifyMerkle(leafA, proof, 0, root));

        proof[0] = leafA;
        proof[1] = nodeCC;
        assertTrue(notary.verifyMerkle(leafB, proof, 1, root));

        assertFalse(notary.verifyMerkle(leafB, proof, 0, root));
    }

    function testRejectsNativeCoin() public {
        vm.deal(address(this), 1 ether);
        vm.expectRevert();
        payable(address(notary)).transfer(1);
    }

    function testRelayerRotation() public {
        vm.prank(relayer);
        notary.setRelayer(address(0xCAFE));
        assertEq(notary.relayer(), address(0xCAFE));
    }
}
